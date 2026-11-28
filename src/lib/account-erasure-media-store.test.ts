import type { Firestore } from "firebase-admin/firestore";
import { describe, expect, it } from "vitest";
import {
  ACCOUNT_ERASURE_LOCKS_COLLECTION,
  OWNED_MEDIA_COLLECTION,
} from "./account-erasure-media";
import {
  AccountMediaLockedError,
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
    }) => Promise<unknown>) => react({
      get: (path) => ({ exists: records.has(path), data: () => records.get(path) }),
      create: (path, data) => {
        if (records.has(path)) throw new Error("Document exists");
        records.set(path, data);
      },
      update: (path, data) => records.set(path, { ...records.get(path), ...data }),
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
