export const ACCOUNT_ERASURE_PHASES = [
  "locked",
  "access-revoked",
  "shared-data-anonymized",
  "private-data-deleted",
  "auth-deleted",
] as const;

export type AccountErasurePhase = (typeof ACCOUNT_ERASURE_PHASES)[number];

export type ActiveErasurePhase = Exclude<AccountErasurePhase, "auth-deleted">;

export interface AccountErasureLease {
  /** Identity accepted and write-locked by the server, not supplied by the browser. */
  uid: string;
  jobId: string;
  token: string;
  phase: ActiveErasurePhase;
}

export interface AccountErasureExecutionStore {
  acquire(jobId: string): Promise<AccountErasureLease | "complete" | null>;
  /** Commit only if both the lease and previous phase still match. */
  checkpoint(lease: AccountErasureLease, next: AccountErasurePhase): Promise<boolean>;
  release(lease: AccountErasureLease): Promise<void>;
}

export interface AccountErasureExecutionEffects {
  // Every effect must be idempotent. A process can stop after the side effect
  // but before its checkpoint, or a worker can lose its lease while in flight.
  revokeAccess(uid: string): Promise<void>;
  anonymizeSharedData(uid: string): Promise<void>;
  deletePrivateData(uid: string): Promise<void>;
  deleteAuthentication(uid: string): Promise<void>;
}

export type AccountErasureExecutionResult =
  | { status: "complete" }
  | { status: "unavailable" }
  | { status: "retry"; phase: AccountErasurePhase };

const steps = {
  locked: ["access-revoked", "revokeAccess"],
  "access-revoked": ["shared-data-anonymized", "anonymizeSharedData"],
  "shared-data-anonymized": ["private-data-deleted", "deletePrivateData"],
  "private-data-deleted": ["auth-deleted", "deleteAuthentication"],
} as const satisfies Record<
  Exclude<AccountErasurePhase, "auth-deleted">,
  readonly [AccountErasurePhase, keyof AccountErasureExecutionEffects]
>;

/** Executes an already verified and write-locked job in a trusted worker. */
export async function executeAccountErasure(
  jobId: string,
  store: AccountErasureExecutionStore,
  effects: AccountErasureExecutionEffects,
): Promise<AccountErasureExecutionResult> {
  const lease = await store.acquire(jobId);
  if (!lease) return { status: "unavailable" };
  if (lease === "complete") return { status: "complete" };

  let current = lease;
  try {
    for (;;) {
      const [next, effect] = steps[current.phase];
      await effects[effect](current.uid);
      if (!(await store.checkpoint(current, next))) return { status: "unavailable" };
      if (next === "auth-deleted") return { status: "complete" };
      current = { ...current, phase: next };
    }
  } catch {
    return { status: "retry", phase: current.phase };
  } finally {
    // A lease timeout is the fallback if release fails. Never turn an
    // already committed result into a report that data is still present.
    await store.release(current).catch(() => undefined);
  }
}
