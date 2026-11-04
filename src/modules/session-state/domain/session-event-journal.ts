import { applySessionEvent, createSessionState } from "./session-state";
import type { SessionEvent, SessionState } from "./types";

export const SESSION_EVENT_JOURNAL_VERSION = 1 as const;

export interface SessionEventRecord {
  eventId: string;
  revision: number;
  recordedAt: number;
  source: string;
  event: SessionEvent;
}

export interface SessionEventJournal {
  version: typeof SESSION_EVENT_JOURNAL_VERSION;
  records: readonly SessionEventRecord[];
}

export type SessionEventWriteDecision = "append" | "duplicate" | "conflict";

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function assertObject(
  value: unknown,
  message: string,
): asserts value is object {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(message);
  }
}

function assertOwnProperties(
  value: object,
  fields: readonly string[],
  message: string,
): void {
  if (
    fields.some((field) => !Object.prototype.hasOwnProperty.call(value, field))
  ) {
    throw new Error(message);
  }
}

function validateRecord(record: SessionEventRecord): void {
  assertObject(record, "session event record must be an object");
  assertOwnProperties(
    record,
    ["eventId", "revision", "recordedAt", "source", "event"],
    "session event record fields must be own properties",
  );
  assertNonEmpty(record.eventId, "session event id must be a non-empty string");
  if (
    !Number.isInteger(record.revision) ||
    !Number.isFinite(record.revision) ||
    record.revision < 0
  ) {
    throw new Error("session event revision must be a non-negative integer");
  }
  if (
    typeof record.recordedAt !== "number" ||
    !Number.isFinite(record.recordedAt)
  ) {
    throw new Error("session event recorded at must be finite");
  }
  assertNonEmpty(
    record.source,
    "session event source must be a non-empty string",
  );
  assertObject(record.event, "session event payload must be an object");
}

function validateRecords(records: readonly SessionEventRecord[]): void {
  if (!Array.isArray(records)) {
    throw new Error("session event journal records must be an array");
  }
  const eventIds = new Set<string>();
  const revisions = new Set<number>();
  for (const record of records) {
    validateRecord(record);
    if (eventIds.has(record.eventId)) {
      throw new Error("session event id is duplicated");
    }
    if (revisions.has(record.revision)) {
      throw new Error("session event revision is duplicated");
    }
    eventIds.add(record.eventId);
    revisions.add(record.revision);
  }
}

function compareRecords(
  left: SessionEventRecord,
  right: SessionEventRecord,
): number {
  if (left.revision < right.revision) return -1;
  if (left.revision > right.revision) return 1;
  if (left.eventId < right.eventId) return -1;
  if (left.eventId > right.eventId) return 1;
  return 0;
}

function cloneRecord(record: SessionEventRecord): SessionEventRecord {
  return {
    ...record,
    event: structuredClone(record.event),
  };
}

function normalizeRecords(
  records: readonly SessionEventRecord[],
): SessionEventRecord[] {
  validateRecords(records);
  return records.map(cloneRecord).sort(compareRecords);
}

function validateJournal(journal: SessionEventJournal): void {
  assertObject(journal, "session event journal must be an object");
  assertOwnProperties(
    journal,
    ["version", "records"],
    "session event journal fields must be own properties",
  );
  if (journal.version !== SESSION_EVENT_JOURNAL_VERSION) {
    throw new Error("session event journal version is unsupported");
  }
  validateRecords(journal.records);
}

function stableSerialize(value: unknown): string {
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map(stableSerialize).join(",")}]`;
  }
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableSerialize(object[key])}`)
    .join(",")}}`;
}

function fingerprintRecord(record: SessionEventRecord): string {
  return stableSerialize(record);
}

export function createSessionEventJournal(
  records: readonly SessionEventRecord[] = [],
): SessionEventJournal {
  return {
    version: SESSION_EVENT_JOURNAL_VERSION,
    records: normalizeRecords(records),
  };
}

export function appendSessionEventRecord(
  journal: SessionEventJournal,
  record: SessionEventRecord,
): SessionEventJournal {
  validateJournal(journal);
  validateRecord(record);
  if (
    journal.records.some((candidate) => candidate.eventId === record.eventId)
  ) {
    throw new Error("session event record already exists");
  }
  if (
    journal.records.some((candidate) => candidate.revision === record.revision)
  ) {
    throw new Error("session event revision already exists");
  }
  return createSessionEventJournal([...journal.records, record]);
}

export function serializeSessionEventJournal(
  journal: SessionEventJournal,
): string {
  validateJournal(journal);
  return JSON.stringify(createSessionEventJournal(journal.records));
}

export function parseSessionEventJournal(
  serialized: string,
): SessionEventJournal {
  if (typeof serialized !== "string") {
    throw new Error("session event journal JSON must be a string");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    throw new Error("session event journal JSON is invalid");
  }
  assertObject(parsed, "session event journal JSON must be an object");
  assertOwnProperties(
    parsed,
    ["version", "records"],
    "session event journal fields must be own properties",
  );
  const envelope = parsed as { version: unknown; records: unknown };
  if (envelope.version !== SESSION_EVENT_JOURNAL_VERSION) {
    throw new Error("session event journal version is unsupported");
  }
  if (!Array.isArray(envelope.records)) {
    throw new Error("session event journal records must be an array");
  }
  return createSessionEventJournal(envelope.records as SessionEventRecord[]);
}

export function replaySessionEventJournal(
  journal: SessionEventJournal,
  initialState: SessionState = createSessionState(),
): SessionState {
  validateJournal(journal);
  let state = initialState;
  for (const record of normalizeRecords(journal.records)) {
    state = applySessionEvent(state, structuredClone(record.event)).state;
  }
  return state;
}

export function classifySessionEventRecordWrite(
  existing: SessionEventRecord | undefined,
  incoming: SessionEventRecord,
): SessionEventWriteDecision {
  validateRecord(incoming);
  if (existing === undefined) return "append";
  validateRecord(existing);
  if (existing.eventId !== incoming.eventId) {
    throw new Error("session event record ids must match");
  }
  return fingerprintRecord(existing) === fingerprintRecord(incoming)
    ? "duplicate"
    : "conflict";
}
