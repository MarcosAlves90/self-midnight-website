import type { SessionState, WeakenedTraitRecoveryPolicy } from "./types";

export interface SessionRecoveryPolicyAuditEntry {
  participantId: string;
  weakenedTraitId: string;
  traitId: string;
  recoveryPolicy: WeakenedTraitRecoveryPolicy;
}

export type SessionRecoveryPolicyAuditChangeKind =
  | "created"
  | "updated"
  | "removed";

export interface SessionRecoveryPolicyAuditChange {
  participantId: string;
  weakenedTraitId: string;
  kind: SessionRecoveryPolicyAuditChangeKind;
  previous?: SessionRecoveryPolicyAuditEntry;
  current?: SessionRecoveryPolicyAuditEntry;
}

function compareEntries(
  left: SessionRecoveryPolicyAuditEntry,
  right: SessionRecoveryPolicyAuditEntry,
): number {
  if (left.participantId < right.participantId) return -1;
  if (left.participantId > right.participantId) return 1;
  if (left.weakenedTraitId < right.weakenedTraitId) return -1;
  if (left.weakenedTraitId > right.weakenedTraitId) return 1;
  if (left.traitId < right.traitId) return -1;
  if (left.traitId > right.traitId) return 1;
  return 0;
}

function getEntryKey(entry: SessionRecoveryPolicyAuditEntry): string {
  return JSON.stringify([entry.participantId, entry.weakenedTraitId]);
}

function areEqual(
  left: SessionRecoveryPolicyAuditEntry,
  right: SessionRecoveryPolicyAuditEntry,
): boolean {
  return (
    left.participantId === right.participantId &&
    left.weakenedTraitId === right.weakenedTraitId &&
    left.traitId === right.traitId &&
    left.recoveryPolicy === right.recoveryPolicy
  );
}

export function projectSessionRecoveryPolicyAudit(
  state: SessionState,
): SessionRecoveryPolicyAuditEntry[] {
  return Object.values(state.participants)
    .flatMap((participant) =>
      (participant.weakenedTraits ?? []).map((weakenedTrait) => ({
        participantId: weakenedTrait.participantId,
        weakenedTraitId: weakenedTrait.id,
        traitId: weakenedTrait.traitId,
        recoveryPolicy: weakenedTrait.recoveryPolicy ?? "automatic",
      })),
    )
    .sort(compareEntries);
}

export function diffSessionRecoveryPolicyAudit(
  before: SessionState,
  after: SessionState,
): SessionRecoveryPolicyAuditChange[] {
  const previousById = new Map(
    projectSessionRecoveryPolicyAudit(before).map((entry) => [
      getEntryKey(entry),
      entry,
    ]),
  );
  const currentById = new Map(
    projectSessionRecoveryPolicyAudit(after).map((entry) => [
      getEntryKey(entry),
      entry,
    ]),
  );
  const keys = new Set([...previousById.keys(), ...currentById.keys()]);
  const changes: SessionRecoveryPolicyAuditChange[] = [];

  for (const key of keys) {
    const previous = previousById.get(key);
    const current = currentById.get(key);
    if (previous === undefined && current !== undefined) {
      changes.push({
        participantId: current.participantId,
        weakenedTraitId: current.weakenedTraitId,
        kind: "created",
        current,
      });
      continue;
    }
    if (previous !== undefined && current === undefined) {
      changes.push({
        participantId: previous.participantId,
        weakenedTraitId: previous.weakenedTraitId,
        kind: "removed",
        previous,
      });
      continue;
    }
    if (
      previous !== undefined &&
      current !== undefined &&
      !areEqual(previous, current)
    ) {
      changes.push({
        participantId: current.participantId,
        weakenedTraitId: current.weakenedTraitId,
        kind: "updated",
        previous,
        current,
      });
    }
  }

  return changes.sort((left, right) => {
    if (left.participantId < right.participantId) return -1;
    if (left.participantId > right.participantId) return 1;
    if (left.weakenedTraitId < right.weakenedTraitId) return -1;
    if (left.weakenedTraitId > right.weakenedTraitId) return 1;
    return 0;
  });
}
