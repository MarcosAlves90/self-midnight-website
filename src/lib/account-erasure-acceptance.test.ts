import type { Firestore, Transaction } from "firebase-admin/firestore";
import { describe, expect, it, vi } from "vitest";
import { acceptAccountErasure, isAccountErasureJobId } from "./account-erasure-acceptance";
import { ACCOUNT_ERASURE_JOBS_COLLECTION } from "./account-erasure-lease-store";
import { ACCOUNT_ERASURE_LOCKS_COLLECTION } from "./account-erasure-media";

function fixture() {
  const records = new Map<string, Record<string, unknown>>();
  const written: string[] = [];
  const transaction = {
    get: (path: string) => ({ exists: records.has(path), data: () => records.get(path) }),
    create: (path: string, data: Record<string, unknown>) => {
      if (records.has(path)) throw new Error("duplicate job");
      records.set(path, data);
      written.push(path);
    },
  };
  let tail = Promise.resolve<unknown>(undefined);
  const db = {
    collection: (collection: string) => ({ doc: (id: string) => collection + "/" + id }),
    runTransaction: (work: (tx: unknown) => unknown) => {
      const result = tail.then(() => work(transaction));
      tail = result.catch(() => undefined);
      return result;
    },
  } as unknown as Firestore;
  return { db, records, written, transaction };
}

describe("durable account erasure acceptance", () => {
  it("commits one verified job and lock for an authenticated UID despite concurrent requests", async () => {
    const { db, records, written, transaction } = fixture();
    const inspect = vi.fn(async (_tx: Transaction, _id: string) => ({
      status: "complete" as const, campaignIds: ["fixture-campaign"], mediaKeys: [],
    }));
    const [first, second] = await Promise.all([
      acceptAccountErasure(db, "test-owner", inspect), acceptAccountErasure(db, "test-owner", inspect),
    ]);
    if (first.status !== "accepted") throw new Error("request not accepted");
    expect(isAccountErasureJobId(first.jobId)).toBe(true);
    expect(second).toEqual({ ...first, alreadyAccepted: true });
    expect(inspect).toHaveBeenCalledTimes(1);
    expect(inspect).toHaveBeenCalledWith(transaction, "test-owner");
    expect(written).toHaveLength(2);
    expect(records.get(ACCOUNT_ERASURE_JOBS_COLLECTION + "/" + first.jobId)).toMatchObject({
      phase: "locked", uid: "test-owner", inventory: { status: "complete", campaignIds: ["fixture-campaign"] },
    });
    expect(records.get(ACCOUNT_ERASURE_LOCKS_COLLECTION + "/test-owner")).toMatchObject({ jobId: first.jobId });
  });

  it.each(["blocked-privileged", "blocked-last-game-master", "blocked-unresolved-references", "blocked-media-pending"] as const)(
    "does not create any job or change access on %s",
    async (status) => {
      const { db, written } = fixture();
      await expect(acceptAccountErasure(db, "test-owner", async () => ({ status }))).resolves.toEqual({ status });
      expect(written).toEqual([]);
    },
  );
});
