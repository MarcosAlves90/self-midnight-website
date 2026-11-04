import { describe, expect, it } from "vitest";

import {
  createEquipmentLifecycleEventRecord,
  createEquipmentLifecycleJournal,
  replayEquipmentLifecycleJournal,
  type EquipmentLifecycleAuthorization,
} from "../../equipment-lifecycle";
import {
  createEquipmentRepairLifecycleDecision,
  type EquipmentRepairLifecycleDecision,
} from "./create-equipment-repair-lifecycle-decision";
import {
  createAuthorizedEquipmentRepairLifecycleRecord,
  type CreateAuthorizedEquipmentRepairLifecycleRecordInput,
} from "./create-authorized-equipment-repair-record";

const equipment = {
  id: "equipment-1",
  name: "Motor do jipe",
  kind: "equipment" as const,
  pointCost: 3,
};

const authorization: EquipmentLifecycleAuthorization = {
  authorizedAdjudicatorIds: ["gm-1"],
};

const metadata = {
  eventId: "repair-record-1",
  revision: 1,
  recordedAt: 1_000,
  source: "gm-session-adapter",
};

const normalDecision: Extract<
  EquipmentRepairLifecycleDecision,
  { kind: "event" }
> = {
  kind: "event",
  event: {
    type: "repair-equipment",
    participantId: "hero-1",
    assetId: equipment.id,
    check: { skillId: "TECNOLOGIA", outcome: "success" },
    source: "technology-check",
  },
};

const juryRigDecision: Extract<
  EquipmentRepairLifecycleDecision,
  { kind: "event" }
> = {
  kind: "event",
  event: {
    type: "jury-rig-equipment",
    participantId: "hero-1",
    assetId: equipment.id,
    mode: "feature-loss",
    check: { skillId: "TECNOLOGIA", outcome: "success" },
    source: "technology-check",
  },
};

const failureDecision: EquipmentRepairLifecycleDecision = {
  kind: "no-event",
  reason: "check-failed",
};

function input(
  decision: EquipmentRepairLifecycleDecision,
  overrides: Partial<CreateAuthorizedEquipmentRepairLifecycleRecordInput> = {},
): CreateAuthorizedEquipmentRepairLifecycleRecordInput {
  return {
    decision,
    adjudicatorId: "gm-1",
    authorization,
    metadata,
    ...overrides,
  };
}

describe("createAuthorizedEquipmentRepairLifecycleRecord", () => {
  it("creates a normal repair record without leaking adjudicator identity", () => {
    const result = createAuthorizedEquipmentRepairLifecycleRecord(
      input(normalDecision),
    );

    expect(result.kind).toBe("record");
    if (result.kind !== "record") throw new Error("expected record");
    expect(result.record).toMatchObject({
      ...metadata,
      event: normalDecision.event,
    });
    expect(result.record.event).not.toHaveProperty("adjudicatorId");
  });

  it("creates a jury-rig record that replays through the existing journal", () => {
    const result = createAuthorizedEquipmentRepairLifecycleRecord(
      input(juryRigDecision, {
        metadata: { ...metadata, revision: 2, recordedAt: 1_001 },
      }),
    );

    expect(result.kind).toBe("record");
    if (result.kind !== "record") throw new Error("expected record");
    const replayed = replayEquipmentLifecycleJournal(
      createEquipmentLifecycleJournal([
        createEquipmentLifecycleEventRecord(
          {
            type: "damage-equipment",
            participantId: "hero-1",
            assetId: equipment.id,
            mode: "feature-loss",
            source: "damage-resolution",
          },
          {
            eventId: "damage-record-1",
            revision: 1,
            recordedAt: 999,
            source: "gm-session-adapter",
          },
        ),
        result.record,
      ]),
      [equipment],
    );

    expect(replayed.entries).toEqual([
      {
        participantId: "hero-1",
        assetId: equipment.id,
        condition: "damaged",
        damage: { lostFeatureCount: 1, circumstancePenalty: 0 },
        juryRigged: {
          mode: "feature-loss",
          status: "active",
          expires: "scene",
        },
      },
    ]);
  });

  it("returns no-record for failures without validating authorization", () => {
    expect(
      createAuthorizedEquipmentRepairLifecycleRecord(
        input(failureDecision, {
          adjudicatorId: "",
          authorization: { authorizedAdjudicatorIds: [] },
        }),
      ),
    ).toEqual({ kind: "no-record", reason: "check-failed" });
  });

  it("delegates authorization and metadata guards", () => {
    expect(() =>
      createAuthorizedEquipmentRepairLifecycleRecord(
        input(normalDecision, {
          adjudicatorId: "other-gm",
        }),
      ),
    ).toThrow("equipment lifecycle adjudicator is not authorized");
    expect(() =>
      createAuthorizedEquipmentRepairLifecycleRecord(
        input(normalDecision, {
          metadata: { ...metadata, eventId: "" },
        }),
      ),
    ).toThrow("equipment lifecycle event id must be a non-empty string");
  });
});
