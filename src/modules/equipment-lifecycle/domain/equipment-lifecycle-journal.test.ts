import { describe, expect, it } from "vitest";

import type { CharacterAsset } from "../../character-assets";
import { createEquipmentLifecycleState } from "./equipment-lifecycle";
import {
  appendEquipmentLifecycleEventRecord,
  classifyEquipmentLifecycleEventRecordWrite,
  createEquipmentLifecycleEventRecord,
  createEquipmentLifecycleJournal,
  parseEquipmentLifecycleJournal,
  replayEquipmentLifecycleJournal,
  serializeEquipmentLifecycleJournal,
  type EquipmentLifecycleEventRecord,
} from "./equipment-lifecycle-journal";

const equipment: CharacterAsset = {
  id: "equipment-1",
  name: "Pistola escondida",
  kind: "equipment",
  pointCost: 2,
};

const device: CharacterAsset = {
  id: "device-1",
  name: "Anel cósmico",
  kind: "device",
  pointCost: 4,
  linkedPowerIds: ["power-1"],
};

const damageRecord: EquipmentLifecycleEventRecord = {
  eventId: "lifecycle-event-1",
  revision: 1,
  recordedAt: 1_000,
  source: "gm-session-adapter",
  event: {
    type: "set-equipment-condition",
    participantId: "hero-1",
    assetId: equipment.id,
    condition: "damaged",
    source: "gm-complication",
  },
};

const restoreRecord: EquipmentLifecycleEventRecord = {
  eventId: "lifecycle-event-2",
  revision: 2,
  recordedAt: 1_001,
  source: "gm-session-adapter",
  event: {
    type: "restore-equipment",
    participantId: "hero-1",
    assetId: equipment.id,
    source: "time-and-resources",
  },
};

describe("equipment lifecycle journal", () => {
  it("creates an immutable record and validates its metadata", () => {
    const event = structuredClone(damageRecord.event);
    const record = createEquipmentLifecycleEventRecord(event, {
      eventId: damageRecord.eventId,
      revision: damageRecord.revision,
      recordedAt: damageRecord.recordedAt,
      source: damageRecord.source,
    });

    expect(record).toEqual(damageRecord);
    expect(record.event).not.toBe(event);
    expect(() =>
      createEquipmentLifecycleEventRecord(event, {
        ...damageRecord,
        eventId: "",
      }),
    ).toThrow("equipment lifecycle event id must be a non-empty string");
  });

  it("sorts, serializes and replays lifecycle decisions against Equipment", () => {
    const journal = createEquipmentLifecycleJournal([
      restoreRecord,
      damageRecord,
    ]);
    const parsed = parseEquipmentLifecycleJournal(
      serializeEquipmentLifecycleJournal(journal),
    );
    const replayed = replayEquipmentLifecycleJournal(parsed, [equipment]);

    expect(parsed.records.map(({ revision }) => revision)).toEqual([1, 2]);
    expect(replayed).toEqual(createEquipmentLifecycleState());
  });

  it("appends immutably and preserves record payloads", () => {
    const journal = createEquipmentLifecycleJournal([damageRecord]);
    const appended = appendEquipmentLifecycleEventRecord(
      journal,
      structuredClone(restoreRecord),
    );

    expect(journal.records).toHaveLength(1);
    expect(appended.records).toHaveLength(2);
    expect(appended.records[0].event).not.toBe(damageRecord.event);
    expect(() =>
      appendEquipmentLifecycleEventRecord(
        appended,
        structuredClone(restoreRecord),
      ),
    ).toThrow("equipment lifecycle event record already exists");
  });

  it("classifies append, equivalent retry and conflicting retry", () => {
    expect(
      classifyEquipmentLifecycleEventRecordWrite(undefined, damageRecord),
    ).toBe("append");
    expect(
      classifyEquipmentLifecycleEventRecordWrite(
        damageRecord,
        structuredClone(damageRecord),
      ),
    ).toBe("duplicate");
    expect(
      classifyEquipmentLifecycleEventRecordWrite(damageRecord, {
        ...damageRecord,
        source: "other-adapter",
      }),
    ).toBe("conflict");
    expect(() =>
      classifyEquipmentLifecycleEventRecordWrite(
        { ...damageRecord, eventId: "different" },
        damageRecord,
      ),
    ).toThrow("equipment lifecycle event record ids must match");
  });

  it("rejects duplicate identity, malformed JSON and unsupported versions", () => {
    expect(() =>
      createEquipmentLifecycleJournal([
        damageRecord,
        { ...restoreRecord, eventId: damageRecord.eventId },
      ]),
    ).toThrow("equipment lifecycle event id is duplicated");
    expect(() =>
      createEquipmentLifecycleJournal([
        damageRecord,
        { ...restoreRecord, revision: damageRecord.revision },
      ]),
    ).toThrow("equipment lifecycle event revision is duplicated");
    expect(() => parseEquipmentLifecycleJournal("not-json")).toThrow(
      "equipment lifecycle journal JSON is invalid",
    );
    expect(() =>
      parseEquipmentLifecycleJournal(
        JSON.stringify({ version: 2, records: [] }),
      ),
    ).toThrow("equipment lifecycle journal version is unsupported");
  });

  it("does not mutate the initial state and validates the catalog during replay", () => {
    const initialState = createEquipmentLifecycleState();
    const before = structuredClone(initialState);

    replayEquipmentLifecycleJournal(
      createEquipmentLifecycleJournal([damageRecord]),
      [equipment],
      initialState,
    );

    expect(initialState).toEqual(before);
    expect(() =>
      replayEquipmentLifecycleJournal(
        createEquipmentLifecycleJournal([damageRecord]),
        [],
      ),
    ).toThrow("asset must exist");
  });

  it("rejects a lifecycle record for a Device before replaying it", () => {
    const deviceRecord: EquipmentLifecycleEventRecord = {
      ...damageRecord,
      eventId: "device-event",
      event: { ...damageRecord.event, assetId: device.id },
    };

    expect(() =>
      replayEquipmentLifecycleJournal(
        createEquipmentLifecycleJournal([deviceRecord]),
        [device],
      ),
    ).toThrow("only equipment can have a lifecycle condition");
  });
});
