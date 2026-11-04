import {
  createSessionRecoveryPolicyAuditRecords,
  type SessionRecoveryPolicyAuditRecord,
} from "./session-recovery-policy-audit-record";

export interface SessionRecoveryPolicyAuditHistoryQuery {
  participantId?: string;
  weakenedTraitId?: string;
  eventId?: string;
  fromRecordedAt?: number;
  toRecordedAt?: number;
  limit?: number;
}

export interface SessionRecoveryPolicyAuditRetentionPolicy {
  now: number;
  maxAgeMs: number;
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateRecord(record: SessionRecoveryPolicyAuditRecord): void {
  if (typeof record !== "object" || record === null) {
    throw new Error("session recovery policy audit record must be an object");
  }
  assertNonEmpty(
    record.recordId,
    "session recovery policy audit record id must be a non-empty string",
  );
  assertNonEmpty(
    record.eventId,
    "session recovery policy audit event id must be a non-empty string",
  );
  assertNonEmpty(
    record.source,
    "session recovery policy audit source must be a non-empty string",
  );
  if (
    !Number.isInteger(record.revision) ||
    !Number.isFinite(record.revision) ||
    record.revision < 0
  ) {
    throw new Error(
      "session recovery policy audit record revision must be a non-negative integer",
    );
  }
  if (
    typeof record.recordedAt !== "number" ||
    !Number.isFinite(record.recordedAt)
  ) {
    throw new Error("session recovery policy audit record time must be finite");
  }
  const generated = createSessionRecoveryPolicyAuditRecords([record.change], {
    eventId: record.eventId,
    revision: record.revision,
    recordedAt: record.recordedAt,
    source: record.source,
  })[0];
  if (generated?.recordId !== record.recordId) {
    throw new Error("session recovery policy audit record id is invalid");
  }
}

function validateRecords(
  records: readonly SessionRecoveryPolicyAuditRecord[],
): void {
  if (!Array.isArray(records)) {
    throw new Error("session recovery policy audit records must be an array");
  }
  const seenRecordIds = new Set<string>();
  for (const record of records) {
    validateRecord(record);
    if (seenRecordIds.has(record.recordId)) {
      throw new Error("session recovery policy audit record is duplicated");
    }
    seenRecordIds.add(record.recordId);
  }
}

function validateQuery(query: SessionRecoveryPolicyAuditHistoryQuery): void {
  if (typeof query !== "object" || query === null) {
    throw new Error("session recovery policy audit query must be an object");
  }
  if (query.participantId !== undefined) {
    assertNonEmpty(
      query.participantId,
      "session recovery policy audit query participant id must be a non-empty string",
    );
  }
  if (query.weakenedTraitId !== undefined) {
    assertNonEmpty(
      query.weakenedTraitId,
      "session recovery policy audit query weakened trait id must be a non-empty string",
    );
  }
  if (query.eventId !== undefined) {
    assertNonEmpty(
      query.eventId,
      "session recovery policy audit query event id must be a non-empty string",
    );
  }
  if (
    query.fromRecordedAt !== undefined &&
    (typeof query.fromRecordedAt !== "number" ||
      !Number.isFinite(query.fromRecordedAt))
  ) {
    throw new Error("session recovery policy audit query start must be finite");
  }
  if (
    query.toRecordedAt !== undefined &&
    (typeof query.toRecordedAt !== "number" ||
      !Number.isFinite(query.toRecordedAt))
  ) {
    throw new Error("session recovery policy audit query end must be finite");
  }
  if (
    query.fromRecordedAt !== undefined &&
    query.toRecordedAt !== undefined &&
    query.fromRecordedAt > query.toRecordedAt
  ) {
    throw new Error("session recovery policy audit query range is invalid");
  }
  if (
    query.limit !== undefined &&
    (!Number.isInteger(query.limit) ||
      !Number.isFinite(query.limit) ||
      query.limit < 0)
  ) {
    throw new Error(
      "session recovery policy audit query limit must be a non-negative integer",
    );
  }
}

function validateRetentionPolicy(
  policy: SessionRecoveryPolicyAuditRetentionPolicy,
): void {
  if (typeof policy !== "object" || policy === null) {
    throw new Error(
      "session recovery policy audit retention policy must be an object",
    );
  }
  if (typeof policy.now !== "number" || !Number.isFinite(policy.now)) {
    throw new Error(
      "session recovery policy audit retention now must be finite",
    );
  }
  if (
    typeof policy.maxAgeMs !== "number" ||
    !Number.isFinite(policy.maxAgeMs) ||
    policy.maxAgeMs < 0
  ) {
    throw new Error(
      "session recovery policy audit retention max age must be a non-negative finite number",
    );
  }
}

function compareRecords(
  left: SessionRecoveryPolicyAuditRecord,
  right: SessionRecoveryPolicyAuditRecord,
): number {
  if (left.recordedAt < right.recordedAt) return -1;
  if (left.recordedAt > right.recordedAt) return 1;
  if (left.revision < right.revision) return -1;
  if (left.revision > right.revision) return 1;
  if (left.recordId < right.recordId) return -1;
  if (left.recordId > right.recordId) return 1;
  return 0;
}

function cloneRecord(
  record: SessionRecoveryPolicyAuditRecord,
): SessionRecoveryPolicyAuditRecord {
  return {
    ...record,
    change: {
      ...record.change,
      ...(record.change.previous === undefined
        ? {}
        : { previous: { ...record.change.previous } }),
      ...(record.change.current === undefined
        ? {}
        : { current: { ...record.change.current } }),
    },
  };
}

export function querySessionRecoveryPolicyAuditRecords(
  records: readonly SessionRecoveryPolicyAuditRecord[],
  query: SessionRecoveryPolicyAuditHistoryQuery = {},
): SessionRecoveryPolicyAuditRecord[] {
  validateRecords(records);
  validateQuery(query);
  return records
    .filter((record) => {
      if (
        query.participantId !== undefined &&
        record.change.participantId !== query.participantId
      ) {
        return false;
      }
      if (
        query.weakenedTraitId !== undefined &&
        record.change.weakenedTraitId !== query.weakenedTraitId
      ) {
        return false;
      }
      if (query.eventId !== undefined && record.eventId !== query.eventId) {
        return false;
      }
      if (
        query.fromRecordedAt !== undefined &&
        record.recordedAt < query.fromRecordedAt
      ) {
        return false;
      }
      if (
        query.toRecordedAt !== undefined &&
        record.recordedAt > query.toRecordedAt
      ) {
        return false;
      }
      return true;
    })
    .sort(compareRecords)
    .slice(0, query.limit)
    .map(cloneRecord);
}

export function planSessionRecoveryPolicyAuditRetention(
  records: readonly SessionRecoveryPolicyAuditRecord[],
  policy: SessionRecoveryPolicyAuditRetentionPolicy,
): string[] {
  validateRecords(records);
  validateRetentionPolicy(policy);
  const cutoff = policy.now - policy.maxAgeMs;
  return records
    .filter((record) => record.recordedAt <= cutoff)
    .sort(compareRecords)
    .map(({ recordId }) => recordId);
}
