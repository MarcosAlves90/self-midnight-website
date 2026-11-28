import type { Firestore } from "firebase-admin/firestore";
import { describe, expect, it } from "vitest";
import { createAccountErasureLeaseStore } from "./account-erasure-lease-store";

function fixture() {
  let time = 1700000000000;
  let record: Record<string, unknown> = {
    uid: "test-uid",
    phase: "locked",
    plan: ["test-private-data"],
  };
  let lock: Record<string, unknown> = { jobId: "job-fixture" };
  const db = {
    collection: (name: string) => ({
      doc: (id: string) => ({ name, id }),
    }),
    runTransaction: async (work: (tx: {
      get: (ref: { name: string }) => { data: () => Record<string, unknown> };
      update: (ref: unknown, delta: Record<string, unknown>) => void;
      set: (ref: { name: string }, data: Record<string, unknown>) => void;
    }) => Promise<unknown>) => work({
      get: (ref) => ({ data: () => ref.name === "privateAccountErasureLocks" ? { ...lock } : { ...record } }),
      update: (_ref, delta) => { record = { ...record, ...delta }; },
      set: (ref, data) => {
        if (ref.name === "privateAccountErasureLocks") lock = { ...data };
        else record = { ...data };
      },
    }),
  } as unknown as Firestore;
  return {
    store: createAccountErasureLeaseStore(db, () => time),
    read: () => record,
    readLock: () => lock,
    advance: (ms: number) => { time += ms; },
  };
}

describe("private account erasure lease", () => {
  it("never skips a phase or honors an expired or replaced lease", async () => {
    const { store, advance, read } = fixture();
    expect(await store.acquire("../not-a-job")).toBeNull();
    const first = await store.acquire("job-fixture");
    if (!first || first === "complete") throw new Error("missing fixture lease");
    expect(await store.acquire("job-fixture")).toBeNull();
    expect(await store.checkpoint(first, "auth-deleted")).toBe(false);
    advance(5 * 60 * 1000);
    expect(await store.checkpoint(first, "access-revoked")).toBe(false);
    const second = await store.acquire("job-fixture");
    if (!second || second === "complete") throw new Error("missing replacement lease");
    expect(second.token).not.toBe(first.token);
    await store.release(first);
    expect(read().leaseToken).toBe(second.token);
    expect(await store.checkpoint(second, "access-revoked")).toBe(true);
    expect(read().phase).toBe("access-revoked");
  });

  it("keeps only an expiring private receipt after authentication is deleted", async () => {
    const { store, read, readLock, advance } = fixture();
    const lease = await store.acquire("job-fixture");
    if (!lease || lease === "complete") throw new Error("missing fixture lease");
    expect(await store.checkpoint(lease, "access-revoked")).toBe(true);
    expect(await store.checkpoint({ ...lease, phase: "access-revoked" }, "shared-data-anonymized")).toBe(true);
    expect(await store.checkpoint({ ...lease, phase: "shared-data-anonymized" }, "private-data-deleted")).toBe(true);
    expect(await store.checkpoint({ ...lease, phase: "private-data-deleted" }, "auth-deleted")).toBe(true);
    expect(Object.keys(read()).sort()).toEqual(["expiresAt", "phase"]);
    expect(Object.keys(readLock())).toEqual(["expiresAt"]);
    expect(await store.acquire("job-fixture")).toBe("complete");
    await store.release(lease);
    expect(read().phase).toBe("auth-deleted");
    advance(7 * 24 * 60 * 60 * 1000);
    expect(await store.acquire("job-fixture")).toBeNull();
  });
});
