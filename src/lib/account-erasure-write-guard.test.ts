import type { Firestore } from "firebase-admin/firestore";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  accountErasureWorkerSecret, AccountErasureWriteLocked,
  ACCOUNT_PRIVILEGE_MUTATIONS_COLLECTION,
  assertAccountNotUnderErasure, assertAccountsNotUnderErasure,
  canAcceptAccountErasure, withAccountAdministrativeFence,
} from "./account-erasure-write-guard";
import { ACCOUNT_ERASURE_LOCKS_COLLECTION } from "./account-erasure-media";

afterEach(() => vi.unstubAllEnvs());

describe("durable write fencing independent of the acceptance switch", () => {
  it("still enforces durable locks and authenticates the worker when new acceptance is disabled", async () => {
    const rows = new Map<string, Record<string, unknown>>();
    const lookup = (path: string) => ({exists: rows.has(path), data: () => rows.get(path)});
    const db = {
      collection: (collection: string) => ({doc: (id: string) => {
        const path = collection + "/" + id;
        return {path, get: async () => lookup(path)};
      }}),
      runTransaction: async (action: (tx: Record<string, unknown>) => unknown) => action({
        get: async (ref: {path: string}) => lookup(ref.path),
        create: (ref: {path: string}, row: Record<string, unknown>) => rows.set(ref.path, row),
        delete: (ref: {path: string}) => rows.delete(ref.path),
      }),
    } as unknown as Firestore;
    const lock = (uid: string) => ACCOUNT_ERASURE_LOCKS_COLLECTION + "/" + uid;
    vi.stubEnv("MIDNIGHT_ACCOUNT_ERASURE_ENABLED", "true");
    vi.stubEnv("MIDNIGHT_ACCOUNT_ERASURE_WORKER_SECRET", "synthetic-worker-secret-fixture-credential");
    expect(canAcceptAccountErasure()).toBe(true);
    await expect(assertAccountNotUnderErasure(db, "owner")).resolves.toBeUndefined();
    rows.set(lock("owner"), {jobId: "synthetic-existing-job"});
    rows.set(lock("previous"), {expiresAt: new Date(Date.now() + 2000)});
    vi.stubEnv("MIDNIGHT_ACCOUNT_ERASURE_ENABLED", "false");
    expect(canAcceptAccountErasure()).toBe(false);
    expect(accountErasureWorkerSecret()).toBe("synthetic-worker-secret-fixture-credential");
    await expect(assertAccountNotUnderErasure(db, "owner")).rejects.toBeInstanceOf(AccountErasureWriteLocked);
    await expect(assertAccountsNotUnderErasure(db, ["unrelated", "previous", "unrelated"])).rejects.toBeInstanceOf(AccountErasureWriteLocked);
    const write = vi.fn(async () => undefined);
    await expect(withAccountAdministrativeFence(db, "owner", write)).rejects.toBeInstanceOf(AccountErasureWriteLocked);
    expect(write).not.toHaveBeenCalled();
    const claim = ACCOUNT_PRIVILEGE_MUTATIONS_COLLECTION + "/unrelated";
    await withAccountAdministrativeFence(db, "unrelated", async () => expect(rows.has(claim)).toBe(true));
    expect(rows.has(claim)).toBe(false);
    vi.stubEnv("MIDNIGHT_ACCOUNT_ERASURE_WORKER_SECRET", "");
    expect(accountErasureWorkerSecret()).toBeUndefined();
    await expect(assertAccountNotUnderErasure(db, "owner")).rejects.toBeInstanceOf(AccountErasureWriteLocked);
  });
});
