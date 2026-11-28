import { randomUUID } from "node:crypto";
import { Timestamp, type Firestore } from "firebase-admin/firestore";
import {
  ACCOUNT_ERASURE_PHASES,
  type AccountErasureExecutionStore,
  type AccountErasureLease,
  type ActiveErasurePhase,
} from "./account-erasure-execution";

import { ACCOUNT_ERASURE_LOCKS_COLLECTION } from "./account-erasure-media";

export const ACCOUNT_ERASURE_JOBS_COLLECTION = "privateAccountErasureJobs";
const leaseMs = 5 * 60 * 1000;
const receiptRetentionMs = 7 * 24 * 60 * 60 * 1000;
const tokenSafetyWindowMs = 2 * 60 * 60 * 1000;

function activePhase(value: unknown): value is ActiveErasurePhase {
  return ACCOUNT_ERASURE_PHASES.some((phase) => phase !== "auth-deleted" && phase === value);
}

function validPathSegment(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 &&
    value.length <= 128 && value !== "." && value !== ".." && !value.includes("/");
}

function expiryMillis(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  if (value instanceof Timestamp) return value.toMillis();
  return Number.NaN;
}

/**
 * Lease and successful checkpoint changes are transactional. An attempt that
 * has expired cannot advance the record, even before a successor takes over.
 */
export function createAccountErasureLeaseStore(
  db: Pick<Firestore, "collection" | "runTransaction">,
  now = Date.now,
): AccountErasureExecutionStore {
  const ref = (jobId: string) => db.collection(ACCOUNT_ERASURE_JOBS_COLLECTION).doc(jobId);

  return {
    async acquire(jobId) {
      if (!validPathSegment(jobId)) return null;
      const job = ref(jobId);
      return db.runTransaction<AccountErasureLease | "complete" | null>(async (tx) => {
        const data = (await tx.get(job)).data();
        if (!data) return null;
        if (data.phase === "auth-deleted") {
          return expiryMillis(data.expiresAt) > now() ? "complete" : null;
        }
        if (!activePhase(data.phase) || !validPathSegment(data.uid)) return null;
        const started = now();
        if (data.leaseUntil != null && (
          !Number.isSafeInteger(data.leaseUntil) || data.leaseUntil > started
        )) return null;
        const token = randomUUID();
        tx.update(job, {
          leaseToken: token, leaseUntil: started + leaseMs,
          nextAttemptAt: new Date(started + leaseMs),
        });
        return { uid: data.uid, jobId, token, phase: data.phase };
      });
    },
    async checkpoint(lease, next) {
      if (
        !validPathSegment(lease.jobId) || !activePhase(lease.phase) ||
        ACCOUNT_ERASURE_PHASES[ACCOUNT_ERASURE_PHASES.indexOf(lease.phase) + 1] !== next
      ) return false;
      const job = ref(lease.jobId);
      return db.runTransaction(async (tx) => {
        const data = (await tx.get(job)).data();
        const updated = now();
        if (
          !data || data.leaseToken !== lease.token || data.phase !== lease.phase ||
          data.uid !== lease.uid || !Number.isSafeInteger(data.leaseUntil) ||
          data.leaseUntil <= updated
        ) return false;
        if (next === "auth-deleted") {
          const lock = db.collection(ACCOUNT_ERASURE_LOCKS_COLLECTION).doc(lease.uid);
          if ((await tx.get(lock)).data()?.jobId !== lease.jobId) return false;
          // Old Firebase tokens are still rejected until the safety window ends.
          // TTL only starts after authentication and data deletion both completed.
          tx.set(lock, { expiresAt: new Date(updated + tokenSafetyWindowMs) });
          // Overwrite the record so no UID, plan or other operational data
          // remains with the private receipt. The ID must be random.
          tx.set(job, {
            phase: next,
            expiresAt: new Date(updated + receiptRetentionMs),
          });
        } else {
          tx.update(job, { phase: next, leaseUntil: updated + leaseMs });
        }
        return true;
      });
    },
    async release(lease) {
      if (!validPathSegment(lease.jobId)) return;
      const job = ref(lease.jobId);
      await db.runTransaction(async (tx) => {
        const data = (await tx.get(job)).data();
        if (!data || data.uid !== lease.uid || data.leaseToken !== lease.token) return;
        tx.update(job, { leaseToken: null, leaseUntil: null });
      });
    },
  };
}
