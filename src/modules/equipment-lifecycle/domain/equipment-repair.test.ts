import { describe, expect, it } from "vitest";

import type { CharacterAsset } from "../../character-assets";
import {
  applyEquipmentLifecycleEvent,
  createEquipmentLifecycleState,
  getEquipmentCondition,
  getEquipmentDamage,
} from "./equipment-lifecycle";
import {
  createEquipmentLifecycleEventRecord,
  createEquipmentLifecycleJournal,
  replayEquipmentLifecycleJournal,
} from "./equipment-lifecycle-journal";
import type { EquipmentLifecycleEvent } from "./types";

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

function repairEvent(
  overrides: Partial<
    Extract<EquipmentLifecycleEvent, { type: "repair-equipment" }>
  > = {},
): Extract<EquipmentLifecycleEvent, { type: "repair-equipment" }> {
  return {
    type: "repair-equipment",
    participantId: "hero-1",
    assetId: equipment.id,
    check: {
      skillId: "TECNOLOGIA",
      outcome: "success",
    },
    source: "technology-check",
    ...overrides,
  };
}

function damagedState() {
  return applyEquipmentLifecycleEvent(
    createEquipmentLifecycleState(),
    [equipment],
    {
      type: "damage-equipment",
      participantId: "hero-1",
      assetId: equipment.id,
      mode: "circumstance-penalty",
      source: "damage-resolution",
    },
  ).state;
}

describe("equipment repair", () => {
  it("removes accumulated damage after a successful Technology repair", () => {
    const damaged = damagedState();
    const repaired = applyEquipmentLifecycleEvent(
      damaged,
      [equipment],
      repairEvent(),
    );

    expect(getEquipmentCondition(repaired.state, "hero-1", equipment.id)).toBe(
      "intact",
    );
    expect(getEquipmentDamage(repaired.state, "hero-1", equipment.id)).toEqual({
      lostFeatureCount: 0,
      circumstancePenalty: 0,
    });
    expect(getEquipmentCondition(damaged, "hero-1", equipment.id)).toBe(
      "damaged",
    );
    expect(repaired.changed).toBe(true);
  });

  it("replays the repair event through the versioned lifecycle journal", () => {
    const journal = createEquipmentLifecycleJournal([
      createEquipmentLifecycleEventRecord(
        {
          type: "damage-equipment",
          participantId: "hero-1",
          assetId: equipment.id,
          mode: "feature-loss",
          source: "damage-resolution",
        },
        {
          eventId: "damage-1",
          revision: 1,
          recordedAt: 1,
          source: "combat-adapter",
        },
      ),
      createEquipmentLifecycleEventRecord(repairEvent(), {
        eventId: "repair-1",
        revision: 2,
        recordedAt: 2,
        source: "skill-adapter",
      }),
    ]);

    expect(replayEquipmentLifecycleJournal(journal, [equipment])).toEqual(
      createEquipmentLifecycleState(),
    );
  });

  it("rejects repairing intact, lost, or destroyed equipment", () => {
    expect(() =>
      applyEquipmentLifecycleEvent(
        createEquipmentLifecycleState(),
        [equipment],
        repairEvent(),
      ),
    ).toThrow("equipment does not need repair");

    for (const condition of ["lost", "destroyed"] as const) {
      const unavailable = applyEquipmentLifecycleEvent(
        createEquipmentLifecycleState(),
        [equipment],
        {
          type: "set-equipment-condition",
          participantId: "hero-1",
          assetId: equipment.id,
          condition,
          source: "gm-adjudication",
        },
      ).state;

      expect(() =>
        applyEquipmentLifecycleEvent(unavailable, [equipment], repairEvent()),
      ).toThrow("lost or destroyed equipment needs replacement");
    }
  });

  it("requires a successful Technology check as the repair evidence", () => {
    expect(() =>
      applyEquipmentLifecycleEvent(
        damagedState(),
        [equipment],
        repairEvent({
          check: {
            skillId: "TECNOLOGIA",
            outcome: "failure" as "success",
          },
        }),
      ),
    ).toThrow("equipment repair requires a successful Technology check");
    expect(() =>
      applyEquipmentLifecycleEvent(
        damagedState(),
        [equipment],
        repairEvent({
          check: {
            skillId: "INVESTIGACAO" as "TECNOLOGIA",
            outcome: "success",
          },
        }),
      ),
    ).toThrow("equipment repair requires Technology check");
    expect(() =>
      applyEquipmentLifecycleEvent(
        damagedState(),
        [equipment],
        repairEvent({ source: "invalid" as "technology-check" }),
      ),
    ).toThrow("equipment repair source is invalid");
  });

  it("keeps Devices outside the repair lifecycle", () => {
    expect(() =>
      applyEquipmentLifecycleEvent(
        createEquipmentLifecycleState(),
        [device],
        repairEvent({ assetId: device.id }),
      ),
    ).toThrow("only equipment can have a lifecycle condition");
  });
});
