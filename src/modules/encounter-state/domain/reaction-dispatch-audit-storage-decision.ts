import type { ReactionDispatchAuditEntry } from "./reaction-dispatch-audit";
import type { ReactionDispatchAuditChange } from "./reaction-dispatch-audit-diff";
import type { ReactionDispatchAuditRecord } from "./reaction-dispatch-audit-record";

export type ReactionDispatchAuditWriteDecision =
  | "append"
  | "duplicate"
  | "conflict";

function entryFingerprint(
  entry: ReactionDispatchAuditEntry | undefined,
): readonly unknown[] | null {
  if (entry === undefined) return null;
  return [
    entry.dispatchId,
    entry.triggerId,
    entry.actorId,
    entry.powerId,
    entry.effectId,
    entry.priority,
    entry.status,
    entry.claimId,
    entry.executionId,
    entry.outcome,
    entry.kind,
    entry.resolutionOutcome,
    entry.message,
  ];
}

function changeFingerprint(
  change: ReactionDispatchAuditChange,
): readonly unknown[] {
  return [
    change.dispatchId,
    change.kind,
    entryFingerprint(change.previous),
    entryFingerprint(change.current),
  ];
}

function recordFingerprint(record: ReactionDispatchAuditRecord): string {
  return JSON.stringify([
    record.recordId,
    record.eventId,
    record.revision,
    record.recordedAt,
    record.source,
    changeFingerprint(record.change),
  ]);
}

export function classifyReactionDispatchAuditWrite(
  existing: ReactionDispatchAuditRecord | undefined,
  incoming: ReactionDispatchAuditRecord,
): ReactionDispatchAuditWriteDecision {
  if (existing === undefined) return "append";
  if (existing.recordId !== incoming.recordId) {
    throw new Error("reaction dispatch audit record ids must match");
  }
  return recordFingerprint(existing) === recordFingerprint(incoming)
    ? "duplicate"
    : "conflict";
}
