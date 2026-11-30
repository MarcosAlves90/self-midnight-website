import { randomUUID } from "node:crypto";
import { isAccountErasureJobId } from "./account-erasure-receipt";
export { isAccountErasureJobId } from "./account-erasure-receipt";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { ACCOUNT_ERASURE_JOBS_COLLECTION } from "./account-erasure-lease-store";
import { ACCOUNT_PRIVILEGE_MUTATIONS_COLLECTION } from "./account-erasure-write-guard";
import { ACCOUNT_ERASURE_LOCKS_COLLECTION } from "./account-erasure-media";

export type AccountErasureBlocker =
  | "blocked-privileged"
  | "blocked-last-game-master"
  | "blocked-unresolved-references"
  | "blocked-media-pending"
  | "blocked-unverified-media";

export type ErasureInventory =
  | { status: AccountErasureBlocker }
  | {
      status: "complete";
      campaignIds: string[];
      mediaKeys: string[];
      grantPaths?: string[];
      /** Kept so jobs accepted before private encounter ledger inventory can still finish. */
      informationOpportunityPaths?: string[];
      privateEncounterLedgerPaths?: string[];
      ownedCharacterIds?: string[];
      subjectEmail?: string;
    };

export type AccountErasureAcceptance =
  | { status: "accepted"; jobId: string; alreadyAccepted: boolean }
  | { status: AccountErasureBlocker };

type Database = Pick<Firestore, "collection" | "runTransaction">;

/** Inspect authoritative references under the same transaction that sets the write lock. */
export type InspectAccountErasure = (transaction: Transaction, uid: string) => Promise<ErasureInventory>;


/**
 * The authenticated identity must be verified before this function. The
 * inventory owns privilege and completeness checks from persisted data; only
 * its approved read set can be locked and placed in the private queue.
 */
export async function acceptAccountErasure(
  db: Database,
  uid: string,
  inspect: InspectAccountErasure,
): Promise<AccountErasureAcceptance> {
  if (!uid || uid.length > 128 || uid.includes("/") || uid === "." || uid === "..") {
    throw new Error("Invalid authenticated identity");
  }
  const lock = db.collection(ACCOUNT_ERASURE_LOCKS_COLLECTION).doc(uid);
  const jobId = randomUUID();
  const job = db.collection(ACCOUNT_ERASURE_JOBS_COLLECTION).doc(jobId);
  return db.runTransaction<AccountErasureAcceptance>(async (transaction) => {
    const existing = await transaction.get(lock);
    if (existing.exists) {
      const existingJobId = existing.data()?.jobId;
      if (!isAccountErasureJobId(existingJobId)) {
        return { status: "blocked-unresolved-references" };
      }
      return { status: "accepted", jobId: existingJobId, alreadyAccepted: true };
    }
    const administrative = db.collection(ACCOUNT_PRIVILEGE_MUTATIONS_COLLECTION).doc(uid);
    if ((await transaction.get(administrative)).exists)
      return { status: "blocked-unresolved-references" };
    const inventory = await inspect(transaction, uid);
    if (inventory.status !== "complete") return { status: inventory.status };
    const now = new Date();
    transaction.create(job, { phase: "locked", uid, inventory, acceptedAt: now, nextAttemptAt: now });
    transaction.create(lock, { jobId, createdAt: now });
    return { status: "accepted", jobId, alreadyAccepted: false };
  });
}
