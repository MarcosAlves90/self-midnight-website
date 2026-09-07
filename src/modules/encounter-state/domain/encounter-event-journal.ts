import { applyEncounterEvent } from "./encounter-state";
import type { EncounterEvent, EncounterState } from "./types";

export const ENCOUNTER_EVENT_JOURNAL_VERSION = 1 as const;

export interface EncounterEventRecordMetadata {
  eventId: string;
  revision: number;
  recordedAt: number;
  source: string;
}

export interface EncounterEventRecord extends EncounterEventRecordMetadata {
  event: EncounterEvent;
}

export interface EncounterEventJournal {
  version: typeof ENCOUNTER_EVENT_JOURNAL_VERSION;
  records: readonly EncounterEventRecord[];
}

export type EncounterEventWriteDecision = "append" | "duplicate" | "conflict";

function assertNonEmpty(
  value: unknown,
  message: string,
): asserts value is string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function assertObject(
  value: unknown,
  message: string,
): asserts value is Record<string, unknown> {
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

function validateRecord(
  record: unknown,
): asserts record is EncounterEventRecord {
  assertObject(record, "encounter event record must be an object");
  assertOwnProperties(
    record,
    ["eventId", "revision", "recordedAt", "source", "event"],
    "encounter event record fields must be own properties",
  );
  assertNonEmpty(
    record.eventId,
    "encounter event record id must be a non-empty string",
  );
  if (
    typeof record.revision !== "number" ||
    !Number.isInteger(record.revision) ||
    record.revision < 0
  ) {
    throw new Error("encounter event revision must be a non-negative integer");
  }
  if (
    typeof record.recordedAt !== "number" ||
    !Number.isFinite(record.recordedAt)
  ) {
    throw new Error("encounter event recorded at must be finite");
  }
  assertNonEmpty(
    record.source,
    "encounter event record source must be a non-empty string",
  );
  assertObject(record.event, "encounter event must be an object");
}

function validateRecords(
  records: unknown,
): asserts records is readonly EncounterEventRecord[] {
  if (!Array.isArray(records)) {
    throw new Error("encounter event journal records must be an array");
  }

  const eventIds = new Set<string>();
  const revisions = new Set<number>();
  for (const record of records) {
    validateRecord(record);
    if (eventIds.has(record.eventId)) {
      throw new Error("encounter event id is duplicated");
    }
    if (revisions.has(record.revision)) {
      throw new Error("encounter event revision is duplicated");
    }
    eventIds.add(record.eventId);
    revisions.add(record.revision);
  }
}

function compareRecords(
  left: EncounterEventRecord,
  right: EncounterEventRecord,
): number {
  const revisionDifference = left.revision - right.revision;
  if (revisionDifference !== 0) {
    return revisionDifference;
  }
  return left.eventId.localeCompare(right.eventId);
}

function cloneRecord(record: EncounterEventRecord): EncounterEventRecord {
  return {
    eventId: record.eventId,
    revision: record.revision,
    recordedAt: record.recordedAt,
    source: record.source,
    event: structuredClone(record.event),
  };
}

function normalizeRecords(
  records: readonly EncounterEventRecord[],
): readonly EncounterEventRecord[] {
  validateRecords(records);
  return records.map(cloneRecord).sort(compareRecords);
}

function validateJournal(
  journal: unknown,
): asserts journal is EncounterEventJournal {
  assertObject(journal, "encounter event journal must be an object");
  assertOwnProperties(
    journal,
    ["version", "records"],
    "encounter event journal fields must be own properties",
  );
  if (journal.version !== ENCOUNTER_EVENT_JOURNAL_VERSION) {
    throw new Error("encounter event journal version is unsupported");
  }
  validateRecords(journal.records);
}

function stableSerialize(value: unknown): string {
  if (value === null) {
    return "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableSerialize).join(",")}]`;
  }
  if (typeof value === "object") {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableSerialize(object[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function fingerprintRecord(record: EncounterEventRecord): string {
  return stableSerialize(record);
}

export function createEncounterEventRecord(
  event: EncounterEvent,
  metadata: EncounterEventRecordMetadata,
): EncounterEventRecord {
  const record = {
    eventId: metadata.eventId,
    revision: metadata.revision,
    recordedAt: metadata.recordedAt,
    source: metadata.source,
    event: structuredClone(event),
  };
  validateRecord(record);
  return record;
}

export function createEncounterEventJournal(
  records: readonly EncounterEventRecord[] = [],
): EncounterEventJournal {
  return {
    version: ENCOUNTER_EVENT_JOURNAL_VERSION,
    records: normalizeRecords(records),
  };
}

export function appendEncounterEventRecord(
  journal: EncounterEventJournal,
  record: EncounterEventRecord,
): EncounterEventJournal {
  validateJournal(journal);
  validateRecord(record);
  if (journal.records.some((current) => current.eventId === record.eventId)) {
    throw new Error("encounter event record already exists");
  }
  if (journal.records.some((current) => current.revision === record.revision)) {
    throw new Error("encounter event revision already exists");
  }
  return createEncounterEventJournal([...journal.records, record]);
}

export function serializeEncounterEventJournal(
  journal: EncounterEventJournal,
): string {
  validateJournal(journal);
  return JSON.stringify(createEncounterEventJournal(journal.records));
}

export function parseEncounterEventJournal(
  json: string,
): EncounterEventJournal {
  if (typeof json !== "string") {
    throw new Error("encounter event journal JSON must be a string");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error("encounter event journal JSON is invalid");
  }

  validateJournal(parsed);
  return createEncounterEventJournal(parsed.records);
}

export function replayEncounterEventJournal(
  journal: EncounterEventJournal,
  initialState: EncounterState,
): EncounterState {
  validateJournal(journal);
  let state = structuredClone(initialState);
  for (const record of normalizeRecords(journal.records)) {
    state = applyEncounterEvent(state, structuredClone(record.event)).state;
  }
  return state;
}

export function classifyEncounterEventRecordWrite(
  existing: EncounterEventRecord | undefined,
  incoming: EncounterEventRecord,
): EncounterEventWriteDecision {
  validateRecord(incoming);
  if (existing === undefined) {
    return "append";
  }
  validateRecord(existing);
  if (existing.eventId !== incoming.eventId) {
    throw new Error("encounter event record ids must match");
  }
  return fingerprintRecord(existing) === fingerprintRecord(incoming)
    ? "duplicate"
    : "conflict";
}
