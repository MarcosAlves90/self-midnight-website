import type { ReactionDispatchAuditEntry } from "./reaction-dispatch-audit";
import type { ReactionDispatchAuditChange } from "./reaction-dispatch-audit-diff";

export interface ReactionDispatchAuditRecordMetadata {
  eventId: string;
  revision: number;
  recordedAt: number;
  source: string;
}

export interface ReactionDispatchAuditRecord extends ReactionDispatchAuditRecordMetadata {
  recordId: string;
  change: ReactionDispatchAuditChange;
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateMetadata(metadata: ReactionDispatchAuditRecordMetadata): void {
  if (typeof metadata !== "object" || metadata === null) {
    throw new Error("reaction dispatch audit metadata must be an object");
  }
  assertNonEmpty(
    metadata.eventId,
    "reaction dispatch audit event id must be a non-empty string",
  );
  if (
    !Number.isInteger(metadata.revision) ||
    !Number.isFinite(metadata.revision) ||
    metadata.revision < 0
  ) {
    throw new Error(
      "reaction dispatch audit revision must be a non-negative integer",
    );
  }
  if (
    typeof metadata.recordedAt !== "number" ||
    !Number.isFinite(metadata.recordedAt)
  ) {
    throw new Error("reaction dispatch audit recorded at must be finite");
  }
  assertNonEmpty(
    metadata.source,
    "reaction dispatch audit source must be a non-empty string",
  );
}

function validateChange(change: ReactionDispatchAuditChange): void {
  if (typeof change !== "object" || change === null) {
    throw new Error("reaction dispatch audit change must be an object");
  }
  assertNonEmpty(
    change.dispatchId,
    "reaction dispatch audit dispatch id must be a non-empty string",
  );
  if (
    change.kind !== "created" &&
    change.kind !== "updated" &&
    change.kind !== "removed"
  ) {
    throw new Error("reaction dispatch audit change kind is invalid");
  }
  if (change.kind === "created" && change.current === undefined) {
    throw new Error("created reaction dispatch audit change needs current");
  }
  if (
    change.kind === "updated" &&
    (change.previous === undefined || change.current === undefined)
  ) {
    throw new Error("updated reaction dispatch audit change needs snapshots");
  }
  if (change.kind === "removed" && change.previous === undefined) {
    throw new Error("removed reaction dispatch audit change needs previous");
  }
}

function cloneEntry(
  entry: ReactionDispatchAuditEntry,
): ReactionDispatchAuditEntry {
  return { ...entry };
}

function cloneChange(
  change: ReactionDispatchAuditChange,
): ReactionDispatchAuditChange {
  const copy: ReactionDispatchAuditChange = {
    dispatchId: change.dispatchId,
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

export function createReactionDispatchAuditRecords(
  changes: readonly ReactionDispatchAuditChange[],
  metadata: ReactionDispatchAuditRecordMetadata,
): ReactionDispatchAuditRecord[] {
  validateMetadata(metadata);
  if (!Array.isArray(changes)) {
    throw new Error("reaction dispatch audit changes must be an array");
  }

  const seenDispatchIds = new Set<string>();
  const sortedChanges = changes.map((change) => {
    validateChange(change);
    if (seenDispatchIds.has(change.dispatchId)) {
      throw new Error("reaction dispatch audit change is duplicated");
    }
    seenDispatchIds.add(change.dispatchId);
    return cloneChange(change);
  });
  sortedChanges.sort((left, right) => {
    if (left.dispatchId < right.dispatchId) return -1;
    if (left.dispatchId > right.dispatchId) return 1;
    return 0;
  });

  return sortedChanges.map((change) => ({
    recordId: JSON.stringify([
      "reaction-dispatch-audit",
      metadata.eventId,
      metadata.revision,
      change.dispatchId,
    ]),
    eventId: metadata.eventId,
    revision: metadata.revision,
    recordedAt: metadata.recordedAt,
    source: metadata.source,
    change,
  }));
}
