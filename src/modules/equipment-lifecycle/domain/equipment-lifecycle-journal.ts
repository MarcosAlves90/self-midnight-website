import {
  applyEquipmentLifecycleEvent,
  createEquipmentLifecycleState,
} from "./equipment-lifecycle";
import type { CharacterAsset } from "../../character-assets";
import type { EquipmentLifecycleEvent, EquipmentLifecycleState } from "./types";

export const EQUIPMENT_LIFECYCLE_JOURNAL_VERSION = 1 as const;

export interface EquipmentLifecycleEventRecordMetadata {
  eventId: string;
  revision: number;
  recordedAt: number;
  source: string;
}

export interface EquipmentLifecycleEventRecord extends EquipmentLifecycleEventRecordMetadata {
  event: EquipmentLifecycleEvent;
}

export interface EquipmentLifecycleJournal {
  version: typeof EQUIPMENT_LIFECYCLE_JOURNAL_VERSION;
  records: readonly EquipmentLifecycleEventRecord[];
}

export type EquipmentLifecycleEventWriteDecision =
  | "append"
  | "duplicate"
  | "conflict";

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
): asserts record is EquipmentLifecycleEventRecord {
  assertObject(record, "equipment lifecycle event record must be an object");
  assertOwnProperties(
    record,
    ["eventId", "revision", "recordedAt", "source", "event"],
    "equipment lifecycle event record fields must be own properties",
  );
  assertNonEmpty(
    record.eventId,
    "equipment lifecycle event id must be a non-empty string",
  );
  if (
    typeof record.revision !== "number" ||
    !Number.isInteger(record.revision) ||
    record.revision < 0
  ) {
    throw new Error(
      "equipment lifecycle event revision must be a non-negative integer",
    );
  }
  if (
    typeof record.recordedAt !== "number" ||
    !Number.isFinite(record.recordedAt)
  ) {
    throw new Error("equipment lifecycle event recorded at must be finite");
  }
  assertNonEmpty(
    record.source,
    "equipment lifecycle event record source must be a non-empty string",
  );
  assertObject(
    record.event,
    "equipment lifecycle event payload must be an object",
  );
}

function validateRecords(
  records: unknown,
): asserts records is readonly EquipmentLifecycleEventRecord[] {
  if (!Array.isArray(records)) {
    throw new Error("equipment lifecycle journal records must be an array");
  }

  const eventIds = new Set<string>();
  const revisions = new Set<number>();
  for (const record of records) {
    validateRecord(record);
    if (eventIds.has(record.eventId)) {
      throw new Error("equipment lifecycle event id is duplicated");
    }
    if (revisions.has(record.revision)) {
      throw new Error("equipment lifecycle event revision is duplicated");
    }
    eventIds.add(record.eventId);
    revisions.add(record.revision);
  }
}

function compareRecords(
  left: EquipmentLifecycleEventRecord,
  right: EquipmentLifecycleEventRecord,
): number {
  const revisionDifference = left.revision - right.revision;
  if (revisionDifference !== 0) return revisionDifference;
  return left.eventId.localeCompare(right.eventId);
}

function cloneRecord(
  record: EquipmentLifecycleEventRecord,
): EquipmentLifecycleEventRecord {
  return {
    eventId: record.eventId,
    revision: record.revision,
    recordedAt: record.recordedAt,
    source: record.source,
    event: structuredClone(record.event),
  };
}

function normalizeRecords(
  records: readonly EquipmentLifecycleEventRecord[],
): readonly EquipmentLifecycleEventRecord[] {
  validateRecords(records);
  return records.map(cloneRecord).sort(compareRecords);
}

function validateJournal(
  value: unknown,
): asserts value is EquipmentLifecycleJournal {
  assertObject(value, "equipment lifecycle journal must be an object");
  assertOwnProperties(
    value,
    ["version", "records"],
    "equipment lifecycle journal fields must be own properties",
  );
  if (value.version !== EQUIPMENT_LIFECYCLE_JOURNAL_VERSION) {
    throw new Error("equipment lifecycle journal version is unsupported");
  }
  validateRecords(value.records);
}

function stableSerialize(value: unknown): string {
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  if (typeof value !== "object") return JSON.stringify(value) ?? "undefined";
  if (Array.isArray(value)) {
    return `[${value.map(stableSerialize).join(",")}]`;
  }
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableSerialize(object[key])}`)
    .join(",")}}`;
}

function fingerprintRecord(record: EquipmentLifecycleEventRecord): string {
  return stableSerialize(record);
}

export function createEquipmentLifecycleEventRecord(
  event: EquipmentLifecycleEvent,
  metadata: EquipmentLifecycleEventRecordMetadata,
): EquipmentLifecycleEventRecord {
  const record: EquipmentLifecycleEventRecord = {
    eventId: metadata.eventId,
    revision: metadata.revision,
    recordedAt: metadata.recordedAt,
    source: metadata.source,
    event: structuredClone(event),
  };
  validateRecord(record);
  return record;
}

export function createEquipmentLifecycleJournal(
  records: readonly EquipmentLifecycleEventRecord[] = [],
): EquipmentLifecycleJournal {
  return {
    version: EQUIPMENT_LIFECYCLE_JOURNAL_VERSION,
    records: normalizeRecords(records),
  };
}

export function appendEquipmentLifecycleEventRecord(
  journal: EquipmentLifecycleJournal,
  record: EquipmentLifecycleEventRecord,
): EquipmentLifecycleJournal {
  validateJournal(journal);
  validateRecord(record);
  if (journal.records.some((current) => current.eventId === record.eventId)) {
    throw new Error("equipment lifecycle event record already exists");
  }
  if (journal.records.some((current) => current.revision === record.revision)) {
    throw new Error("equipment lifecycle event revision already exists");
  }
  return createEquipmentLifecycleJournal([...journal.records, record]);
}

export function serializeEquipmentLifecycleJournal(
  journal: EquipmentLifecycleJournal,
): string {
  validateJournal(journal);
  return JSON.stringify(createEquipmentLifecycleJournal(journal.records));
}

export function parseEquipmentLifecycleJournal(
  serialized: string,
): EquipmentLifecycleJournal {
  if (typeof serialized !== "string") {
    throw new Error("equipment lifecycle journal JSON must be a string");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    throw new Error("equipment lifecycle journal JSON is invalid");
  }

  validateJournal(parsed);
  return createEquipmentLifecycleJournal(parsed.records);
}

export function replayEquipmentLifecycleJournal(
  journal: EquipmentLifecycleJournal,
  assets: readonly CharacterAsset[],
  initialState: EquipmentLifecycleState = createEquipmentLifecycleState(),
): EquipmentLifecycleState {
  validateJournal(journal);
  let state = structuredClone(initialState);
  for (const record of normalizeRecords(journal.records)) {
    state = applyEquipmentLifecycleEvent(
      state,
      assets,
      structuredClone(record.event),
    ).state;
  }
  return state;
}

export function classifyEquipmentLifecycleEventRecordWrite(
  existing: EquipmentLifecycleEventRecord | undefined,
  incoming: EquipmentLifecycleEventRecord,
): EquipmentLifecycleEventWriteDecision {
  validateRecord(incoming);
  if (existing === undefined) return "append";
  validateRecord(existing);
  if (existing.eventId !== incoming.eventId) {
    throw new Error("equipment lifecycle event record ids must match");
  }
  return fingerprintRecord(existing) === fingerprintRecord(incoming)
    ? "duplicate"
    : "conflict";
}
