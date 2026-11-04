import type { SessionRecoveryPolicyAuditEntry } from "./session-recovery-policy-audit";
import type { SessionRecoveryPolicyAuditRecord } from "./session-recovery-policy-audit-record";
import { querySessionRecoveryPolicyAuditRecords } from "./session-recovery-policy-audit-history";

export type SessionRecoveryPolicyAuditWriteDecision =
  | "append"
  | "duplicate"
  | "conflict";

function entryFingerprint(
  entry: SessionRecoveryPolicyAuditEntry | undefined,
): readonly unknown[] | null {
  if (entry === undefined) return null;
  return [
    entry.participantId,
    entry.weakenedTraitId,
    entry.traitId,
    entry.recoveryPolicy,
  ];
}

function changeFingerprint(
  record: SessionRecoveryPolicyAuditRecord,
): readonly unknown[] {
  return [
    record.change.participantId,
    record.change.weakenedTraitId,
    record.change.kind,
    entryFingerprint(record.change.previous),
    entryFingerprint(record.change.current),
  ];
}

function recordFingerprint(record: SessionRecoveryPolicyAuditRecord): string {
  return JSON.stringify([
    record.recordId,
    record.eventId,
    record.revision,
    record.recordedAt,
    record.source,
    changeFingerprint(record),
  ]);
}

function validateRecord(record: SessionRecoveryPolicyAuditRecord): void {
  querySessionRecoveryPolicyAuditRecords([record]);
}

export function classifySessionRecoveryPolicyAuditRecordWrite(
  existing: SessionRecoveryPolicyAuditRecord | undefined,
  incoming: SessionRecoveryPolicyAuditRecord,
): SessionRecoveryPolicyAuditWriteDecision {
  if (existing !== undefined && existing.recordId !== incoming.recordId) {
    throw new Error("session recovery policy audit record ids must match");
  }
  validateRecord(incoming);
  if (existing === undefined) return "append";
  validateRecord(existing);
  return recordFingerprint(existing) === recordFingerprint(incoming)
    ? "duplicate"
    : "conflict";
}
