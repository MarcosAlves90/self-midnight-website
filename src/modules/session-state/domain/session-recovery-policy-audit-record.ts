import { isWeakenedTraitRecoveryPolicy } from "./types";
import type {
  SessionRecoveryPolicyAuditChange,
  SessionRecoveryPolicyAuditEntry,
} from "./session-recovery-policy-audit";

export interface SessionRecoveryPolicyAuditRecordMetadata {
  eventId: string;
  revision: number;
  recordedAt: number;
  source: string;
}

export interface SessionRecoveryPolicyAuditRecord extends SessionRecoveryPolicyAuditRecordMetadata {
  recordId: string;
  change: SessionRecoveryPolicyAuditChange;
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateMetadata(
  metadata: SessionRecoveryPolicyAuditRecordMetadata,
): void {
  if (typeof metadata !== "object" || metadata === null) {
    throw new Error("session recovery policy audit metadata must be an object");
  }
  assertNonEmpty(
    metadata.eventId,
    "session recovery policy audit event id must be a non-empty string",
  );
  if (
    !Number.isInteger(metadata.revision) ||
    !Number.isFinite(metadata.revision) ||
    metadata.revision < 0
  ) {
    throw new Error(
      "session recovery policy audit revision must be a non-negative integer",
    );
  }
  if (
    typeof metadata.recordedAt !== "number" ||
    !Number.isFinite(metadata.recordedAt)
  ) {
    throw new Error("session recovery policy audit recorded at must be finite");
  }
  assertNonEmpty(
    metadata.source,
    "session recovery policy audit source must be a non-empty string",
  );
}

function validateEntry(entry: SessionRecoveryPolicyAuditEntry): void {
  if (typeof entry !== "object" || entry === null) {
    throw new Error("session recovery policy audit entry must be an object");
  }
  assertNonEmpty(
    entry.participantId,
    "session recovery policy audit participant id must be a non-empty string",
  );
  assertNonEmpty(
    entry.weakenedTraitId,
    "session recovery policy audit weakened trait id must be a non-empty string",
  );
  assertNonEmpty(
    entry.traitId,
    "session recovery policy audit trait id must be a non-empty string",
  );
  if (!isWeakenedTraitRecoveryPolicy(entry.recoveryPolicy)) {
    throw new Error("session recovery policy audit recovery policy is invalid");
  }
}

function validateChange(change: SessionRecoveryPolicyAuditChange): void {
  if (typeof change !== "object" || change === null) {
    throw new Error("session recovery policy audit change must be an object");
  }
  assertNonEmpty(
    change.participantId,
    "session recovery policy audit participant id must be a non-empty string",
  );
  assertNonEmpty(
    change.weakenedTraitId,
    "session recovery policy audit weakened trait id must be a non-empty string",
  );
  if (
    change.kind !== "created" &&
    change.kind !== "updated" &&
    change.kind !== "removed"
  ) {
    throw new Error("session recovery policy audit change kind is invalid");
  }
  if (change.kind === "created" && change.current === undefined) {
    throw new Error(
      "created session recovery policy audit change needs current",
    );
  }
  if (
    change.kind === "updated" &&
    (change.previous === undefined || change.current === undefined)
  ) {
    throw new Error(
      "updated session recovery policy audit change needs snapshots",
    );
  }
  if (change.kind === "removed" && change.previous === undefined) {
    throw new Error(
      "removed session recovery policy audit change needs previous",
    );
  }
  if (change.previous !== undefined) {
    validateEntry(change.previous);
    if (
      change.previous.participantId !== change.participantId ||
      change.previous.weakenedTraitId !== change.weakenedTraitId
    ) {
      throw new Error(
        "session recovery policy audit previous snapshot identity must match",
      );
    }
  }
  if (change.current !== undefined) {
    validateEntry(change.current);
    if (
      change.current.participantId !== change.participantId ||
      change.current.weakenedTraitId !== change.weakenedTraitId
    ) {
      throw new Error(
        "session recovery policy audit current snapshot identity must match",
      );
    }
  }
}

function compareChanges(
  left: SessionRecoveryPolicyAuditChange,
  right: SessionRecoveryPolicyAuditChange,
): number {
  if (left.participantId < right.participantId) return -1;
  if (left.participantId > right.participantId) return 1;
  if (left.weakenedTraitId < right.weakenedTraitId) return -1;
  if (left.weakenedTraitId > right.weakenedTraitId) return 1;
  return 0;
}

function cloneEntry(
  entry: SessionRecoveryPolicyAuditEntry,
): SessionRecoveryPolicyAuditEntry {
  return { ...entry };
}

function cloneChange(
  change: SessionRecoveryPolicyAuditChange,
): SessionRecoveryPolicyAuditChange {
  const copy: SessionRecoveryPolicyAuditChange = {
    participantId: change.participantId,
    weakenedTraitId: change.weakenedTraitId,
    kind: change.kind,
  };
  if (change.previous !== undefined) {
    copy.previous = cloneEntry(change.previous);
  }
  if (change.current !== undefined) {
    copy.current = cloneEntry(change.current);
  }
  return copy;
}

function createRecordId(
  metadata: SessionRecoveryPolicyAuditRecordMetadata,
  change: SessionRecoveryPolicyAuditChange,
): string {
  return JSON.stringify([
    "session-recovery-policy-audit",
    metadata.eventId,
    metadata.revision,
    change.participantId,
    change.weakenedTraitId,
  ]);
}

export function createSessionRecoveryPolicyAuditRecords(
  changes: readonly SessionRecoveryPolicyAuditChange[],
  metadata: SessionRecoveryPolicyAuditRecordMetadata,
): SessionRecoveryPolicyAuditRecord[] {
  validateMetadata(metadata);
  if (!Array.isArray(changes)) {
    throw new Error("session recovery policy audit changes must be an array");
  }

  const seenIdentities = new Set<string>();
  const sortedChanges = changes
    .map((change) => {
      validateChange(change);
      const identity = JSON.stringify([
        change.participantId,
        change.weakenedTraitId,
      ]);
      if (seenIdentities.has(identity)) {
        throw new Error("session recovery policy audit change is duplicated");
      }
      seenIdentities.add(identity);
      return cloneChange(change);
    })
    .sort(compareChanges);

  return sortedChanges.map((change) => ({
    recordId: createRecordId(metadata, change),
    eventId: metadata.eventId,
    revision: metadata.revision,
    recordedAt: metadata.recordedAt,
    source: metadata.source,
    change,
  }));
}
