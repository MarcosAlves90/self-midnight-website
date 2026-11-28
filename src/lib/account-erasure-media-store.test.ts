import type { Firestore } from "firebase-admin/firestore";
import { describe, expect, it, vi } from "vitest";
import {
  ACCOUNT_ERASURE_LOCKS_COLLECTION,
  OWNED_MEDIA_COLLECTION,
} from "./account-erasure-media";
import {
  ABANDONED_UPLOAD_QUARANTINE_MS,
  AccountMediaLockedError,
  quarantineMediaUploadIdentity,
  reconcileAbandonedMediaUpload,
  claimMediaDeletion,
  finalizeMediaUpload,
  reserveMediaUpload,
} from "./account-erasure-media-store";

function fixture() {
  const records = new Map<string, Record<string, unknown>>();
  const firestore = {
    collection: (name: string) => ({
      doc: (id: string) => name + "/" + id,
    }),
    runTransaction: async (react: (tx: {
      get: (path: string) => { exists: boolean; data: () => unknown };
      create: (path: string, data: Record<string, unknown>) => void;
      update: (path: string, data: Record<string, unknown>) => void;
      delete: (path: string) => void;
    }) => Promise<unknown>) => react({
      get: (path) => ({ exists: records.has(path), data: () => records.get(path) }),
      create: (path, data) => {
        if (records.has(path)) throw new Error("Document exists");
        records.set(path, data);
      },
      update: (path, data) => records.set(path, { ...records.get(path), ...data }),
      delete: (path) => { records.delete(path); },
    }),
  } as unknown as Firestore;
  return { firestore, records };
}

describe("account media ownership transactions", () => {
  it("does not expose a pending upload as deletable, preserves owner, and retries deletion", async () => {
    const { firestore, records } = fixture();
    const avatar = await reserveMediaUpload(firestore, "fixture-a", "avatar");
    const path = OWNED_MEDIA_COLLECTION + "/" + avatar.assetKey;
    expect(records.get(path)).toMatchObject({ uid: "fixture-a", state: "uploading", scope: "avatar" });
    expect(await claimMediaDeletion(firestore, "fixture-a", avatar.publicId)).toBeUndefined();
    await expect(finalizeMediaUpload(firestore, "fixture-b", avatar)).rejects.toThrow();
    await finalizeMediaUpload(firestore, "fixture-a", avatar);
    expect(await claimMediaDeletion(firestore, "fixture-b", avatar.publicId)).toBeUndefined();
    expect(records.get(path)?.state).toBe("ready");
    const claimed = await claimMediaDeletion(firestore, "fixture-a", avatar.publicId);
    expect(claimed?.scope).toBe("avatar");
    expect(records.get(path)?.state).toBe("deleting");
    expect(await claimMediaDeletion(firestore, "fixture-a", avatar.publicId)).toEqual(claimed);
  });

  it("bypasses external ownership changes when an erasure lock already exists", async () => {
    const { firestore, records } = fixture();
    const avatar = await reserveMediaUpload(firestore, "fixture", "avatar");
    await finalizeMediaUpload(firestore, "fixture", avatar);
    records.set(ACCOUNT_ERASURE_LOCKS_COLLECTION + "/fixture", { marker: true });
    await expect(reserveMediaUpload(firestore, "fixture", "avatar")).rejects.toBeInstanceOf(AccountMediaLockedError);
    await expect(claimMediaDeletion(firestore, "fixture", avatar.publicId)).rejects.toBeInstanceOf(AccountMediaLockedError);
    expect(records.get(OWNED_MEDIA_COLLECTION + "/" + avatar.assetKey)?.state).toBe("ready");
  });
});


describe("trusted abandoned-upload reconciliation", () => {
  it.each([false, true])("does not retain a stale ownership record after provider verifies exact reserved ID (%s asset exists)", async (present) => {
    const { firestore, records } = fixture();
    const pending = await reserveMediaUpload(firestore, "synthetic", "avatar");
    const retried = await reserveMediaUpload(firestore, "synthetic", "avatar");
    await finalizeMediaUpload(firestore, "synthetic", retried);
    const path = OWNED_MEDIA_COLLECTION + "/" + pending.assetKey;
    const recorded = Number(records.get(path)?.updatedAt);
    const provider = new Set(present ? [pending.publicId, retried.publicId] : [retried.publicId]);
    const destroy = vi.fn(async (id: string) => { provider.delete(id); }); // success or verified not-found
    expect(await reconcileAbandonedMediaUpload(firestore, pending.assetKey, destroy, recorded + 100)).toBe(false);
    expect(destroy).not.toHaveBeenCalled();
    expect(await reconcileAbandonedMediaUpload(firestore, pending.assetKey, destroy, recorded + ABANDONED_UPLOAD_QUARANTINE_MS + 1)).toBe(true);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(destroy).toHaveBeenCalledWith(pending.publicId);
    expect(records.has(path)).toBe(false);
    expect(provider.has(pending.publicId)).toBe(false);
    expect(provider.has(retried.publicId)).toBe(true);
    await expect(finalizeMediaUpload(firestore, "synthetic", pending)).rejects.toThrow();
  });

  it("fences finalization in flight and keeps a provider failure for a later worker retry", async () => {
    const { firestore, records } = fixture();
    const pending = await reserveMediaUpload(firestore, "synthetic", "character");
    const path = OWNED_MEDIA_COLLECTION + "/" + pending.assetKey;
    const now = Number(records.get(path)?.updatedAt) + ABANDONED_UPLOAD_QUARANTINE_MS + 1;
    let flush: () => void = () => undefined;
    let began: () => void = () => undefined;
    let fail: (error: Error) => void = () => undefined;
    const started = new Promise<void>((resolve) => { began = resolve; });
    const destroy = vi.fn(() => new Promise<void>((resolve, reject) => { flush = resolve; fail = reject; began(); }));
    const processing = reconcileAbandonedMediaUpload(firestore, pending.assetKey, destroy, now);
    await started;
    await expect(finalizeMediaUpload(firestore, "synthetic", pending)).rejects.toThrow();
    expect(await reconcileAbandonedMediaUpload(firestore, pending.assetKey, destroy, now)).toBe(false);
    fail(new Error("fixture unavailable"));
    await expect(processing).rejects.toThrow("fixture unavailable");
    expect(records.get(path)).toMatchObject({ state: "uploading" });
    const retryStarted = now + ABANDONED_UPLOAD_QUARANTINE_MS + 1;
    const retry = reconcileAbandonedMediaUpload(firestore, pending.assetKey, destroy, retryStarted);
    await vi.waitFor(() => expect(destroy).toHaveBeenCalledTimes(2));
    flush();
    expect(await retry).toBe(true);
    expect(records.has(path)).toBe(false);
  });

  it("never reconciles untrusted IDs, ready records or an explicitly quarantined mismatch", async () => {
    const { firestore, records } = fixture();
    const pending = await reserveMediaUpload(firestore, "synthetic", "avatar");
    await quarantineMediaUploadIdentity(firestore, "synthetic", pending);
    const stable = await reserveMediaUpload(firestore, "synthetic", "avatar");
    await finalizeMediaUpload(firestore, "synthetic", stable);
    const bad = await reserveMediaUpload(firestore, "synthetic", "avatar");
    const badRow = records.get(OWNED_MEDIA_COLLECTION + "/" + bad.assetKey)!;
    badRow.publicId = stable.publicId;
    const destroy = vi.fn();
    const later = Date.now() + 10 * ABANDONED_UPLOAD_QUARANTINE_MS;
    for (const key of [pending.assetKey, stable.assetKey, bad.assetKey, "foreign-id"]) {
      expect(await reconcileAbandonedMediaUpload(firestore, key, destroy, later)).toBe(false);
    }
    expect(destroy).not.toHaveBeenCalled();
    expect(records.get(OWNED_MEDIA_COLLECTION + "/" + pending.assetKey)?.state).toBe("upload-identity-unverified");
  });
});
