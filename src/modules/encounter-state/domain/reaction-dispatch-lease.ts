import type { EncounterReactionDispatchRelease, EncounterState } from "./types";

export interface ReactionDispatchLease {
  dispatchId: string;
  claimId: string;
  claimedAt: number;
}

export interface ReactionDispatchLeaseExpiryPolicy {
  now: number;
  maxAgeMs: number;
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateLease(lease: ReactionDispatchLease): void {
  if (typeof lease !== "object" || lease === null) {
    throw new Error("reaction dispatch lease must be an object");
  }
  assertNonEmpty(
    lease.dispatchId,
    "reaction dispatch lease dispatch id must be a non-empty string",
  );
  assertNonEmpty(
    lease.claimId,
    "reaction dispatch lease claim id must be a non-empty string",
  );
  if (
    typeof lease.claimedAt !== "number" ||
    !Number.isFinite(lease.claimedAt)
  ) {
    throw new Error("reaction dispatch claimed at must be finite");
  }
}

function validateExpiryPolicy(policy: ReactionDispatchLeaseExpiryPolicy): void {
  if (typeof policy !== "object" || policy === null) {
    throw new Error("reaction dispatch expiry policy must be an object");
  }
  if (typeof policy.now !== "number" || !Number.isFinite(policy.now)) {
    throw new Error("reaction dispatch expiry now must be finite");
  }
  if (
    typeof policy.maxAgeMs !== "number" ||
    !Number.isFinite(policy.maxAgeMs) ||
    policy.maxAgeMs < 0
  ) {
    throw new Error(
      "reaction dispatch max age must be a non-negative finite number",
    );
  }
}

export function planExpiredReactionDispatchReleases(
  state: EncounterState,
  leases: readonly ReactionDispatchLease[],
  policy: ReactionDispatchLeaseExpiryPolicy,
): EncounterReactionDispatchRelease[] {
  validateExpiryPolicy(policy);
  if (!Array.isArray(leases)) {
    throw new Error("reaction dispatch leases must be an array");
  }

  const seenDispatchIds = new Set<string>();
  for (const lease of leases) {
    validateLease(lease);
    if (seenDispatchIds.has(lease.dispatchId)) {
      throw new Error("reaction dispatch lease is duplicated");
    }
    seenDispatchIds.add(lease.dispatchId);
  }

  return leases
    .filter((lease) => {
      const dispatch = state.reactionDispatchesById?.[lease.dispatchId];
      if (
        dispatch?.status !== "claimed" ||
        dispatch.claimId !== lease.claimId
      ) {
        return false;
      }
      return policy.now - lease.claimedAt >= policy.maxAgeMs;
    })
    .sort((left, right) => {
      if (left.dispatchId < right.dispatchId) return -1;
      if (left.dispatchId > right.dispatchId) return 1;
      return 0;
    })
    .map(({ dispatchId, claimId }) => ({ dispatchId, claimId }));
}
