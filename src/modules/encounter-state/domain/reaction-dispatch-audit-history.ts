import type { ReactionDispatchAuditEntry } from "./reaction-dispatch-audit";
import type { ReactionDispatchAuditRecord } from "./reaction-dispatch-audit-record";

export interface ReactionDispatchAuditHistoryQuery {
  dispatchId?: string;
  eventId?: string;
  fromRecordedAt?: number;
  toRecordedAt?: number;
  limit?: number;
}

export interface ReactionDispatchAuditRetentionPolicy {
  now: number;
  maxAgeMs: number;
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateRecords(
  records: readonly ReactionDispatchAuditRecord[],
): void {
  if (!Array.isArray(records)) {
    throw new Error("reaction dispatch audit records must be an array");
  }
  const seenRecordIds = new Set<string>();
  for (const record of records) {
    if (typeof record !== "object" || record === null) {
      throw new Error("reaction dispatch audit record must be an object");
    }
    assertNonEmpty(
      record.recordId,
      "reaction dispatch audit record id must be a non-empty string",
    );
    if (seenRecordIds.has(record.recordId)) {
      throw new Error("reaction dispatch audit record is duplicated");
    }
    seenRecordIds.add(record.recordId);
    if (
      !Number.isInteger(record.revision) ||
      !Number.isFinite(record.revision) ||
      record.revision < 0
    ) {
      throw new Error(
        "reaction dispatch audit record revision must be a non-negative integer",
      );
    }
    if (
      typeof record.recordedAt !== "number" ||
      !Number.isFinite(record.recordedAt)
    ) {
      throw new Error("reaction dispatch audit record time must be finite");
    }
  }
}

function validateQuery(query: ReactionDispatchAuditHistoryQuery): void {
  if (typeof query !== "object" || query === null) {
    throw new Error("reaction dispatch audit query must be an object");
  }
  if (query.dispatchId !== undefined) {
    assertNonEmpty(
      query.dispatchId,
      "reaction dispatch audit query dispatch id must be a non-empty string",
    );
  }
  if (query.eventId !== undefined) {
    assertNonEmpty(
      query.eventId,
      "reaction dispatch audit query event id must be a non-empty string",
    );
  }
  if (
    query.fromRecordedAt !== undefined &&
    (typeof query.fromRecordedAt !== "number" ||
      !Number.isFinite(query.fromRecordedAt))
  ) {
    throw new Error("reaction dispatch audit query start must be finite");
  }
  if (
    query.toRecordedAt !== undefined &&
    (typeof query.toRecordedAt !== "number" ||
      !Number.isFinite(query.toRecordedAt))
  ) {
    throw new Error("reaction dispatch audit query end must be finite");
  }
  if (
    query.fromRecordedAt !== undefined &&
    query.toRecordedAt !== undefined &&
    query.fromRecordedAt > query.toRecordedAt
  ) {
    throw new Error("reaction dispatch audit query range is invalid");
  }
  if (
    query.limit !== undefined &&
    (!Number.isInteger(query.limit) ||
      !Number.isFinite(query.limit) ||
      query.limit < 0)
  ) {
    throw new Error(
      "reaction dispatch audit query limit must be a non-negative integer",
    );
  }
}

function validateRetentionPolicy(
  policy: ReactionDispatchAuditRetentionPolicy,
): void {
  if (typeof policy !== "object" || policy === null) {
    throw new Error(
      "reaction dispatch audit retention policy must be an object",
    );
  }
  if (typeof policy.now !== "number" || !Number.isFinite(policy.now)) {
    throw new Error("reaction dispatch audit retention now must be finite");
  }
  if (
    typeof policy.maxAgeMs !== "number" ||
    !Number.isFinite(policy.maxAgeMs) ||
    policy.maxAgeMs < 0
  ) {
    throw new Error(
      "reaction dispatch audit retention max age must be a non-negative finite number",
    );
  }
}

function compareRecords(
  left: ReactionDispatchAuditRecord,
  right: ReactionDispatchAuditRecord,
): number {
  if (left.recordedAt < right.recordedAt) return -1;
  if (left.recordedAt > right.recordedAt) return 1;
  if (left.revision < right.revision) return -1;
  if (left.revision > right.revision) return 1;
  if (left.recordId < right.recordId) return -1;
  if (left.recordId > right.recordId) return 1;
  return 0;
}

function cloneEntry(
  entry: ReactionDispatchAuditEntry,
): ReactionDispatchAuditEntry {
  return { ...entry };
}

function cloneRecord(
  record: ReactionDispatchAuditRecord,
): ReactionDispatchAuditRecord {
  const change = {
    dispatchId: record.change.dispatchId,
    kind: record.change.kind,
    ...(record.change.previous === undefined
      ? {}
      : { previous: cloneEntry(record.change.previous) }),
    ...(record.change.current === undefined
      ? {}
      : { current: cloneEntry(record.change.current) }),
  };
  return { ...record, change };
}

export function queryReactionDispatchAuditRecords(
  records: readonly ReactionDispatchAuditRecord[],
  query: ReactionDispatchAuditHistoryQuery = {},
): ReactionDispatchAuditRecord[] {
  validateRecords(records);
  validateQuery(query);
  return records
    .filter((record) => {
      if (
        query.dispatchId !== undefined &&
        record.change.dispatchId !== query.dispatchId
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

export function planReactionDispatchAuditRetention(
  records: readonly ReactionDispatchAuditRecord[],
  policy: ReactionDispatchAuditRetentionPolicy,
): string[] {
  validateRecords(records);
  validateRetentionPolicy(policy);
  const cutoff = policy.now - policy.maxAgeMs;
  return records
    .filter((record) => record.recordedAt <= cutoff)
    .sort(compareRecords)
    .map(({ recordId }) => recordId);
}
