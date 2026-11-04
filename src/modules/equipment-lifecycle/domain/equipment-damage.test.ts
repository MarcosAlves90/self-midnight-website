import { describe, expect, it } from "vitest";

import type { CharacterAsset } from "../../character-assets";
import type { EquipmentLifecycleEvent } from "./types";
import {
  applyEquipmentLifecycleEvent,
  createEquipmentLifecycleState,
  getEquipmentDamage,
} from "./equipment-lifecycle";

const equipment: CharacterAsset = {
  id: "equipment-1",
  name: "Pistola escondida",
  kind: "equipment",
  pointCost: 2,
};

function damageEvent(
  mode: "feature-loss" | "circumstance-penalty",
): Extract<EquipmentLifecycleEvent, { type: "damage-equipment" }> {
  return {
    type: "damage-equipment",
    participantId: "hero-1",
    assetId: equipment.id,
    mode,
    source: "damage-resolution",
  };
}

describe("equipment damage degradation", () => {
  it("records one lost Feature or one circumstance penalty per damage", () => {
    const featureLoss = applyEquipmentLifecycleEvent(
      createEquipmentLifecycleState(),
      [equipment],
      damageEvent("feature-loss"),
    ).state;
    const circumstancePenalty = applyEquipmentLifecycleEvent(
      createEquipmentLifecycleState(),
      [equipment],
      damageEvent("circumstance-penalty"),
    ).state;

    expect(getEquipmentDamage(featureLoss, "hero-1", equipment.id)).toEqual({
      lostFeatureCount: 1,
      circumstancePenalty: 0,
    });
    expect(
      getEquipmentDamage(circumstancePenalty, "hero-1", equipment.id),
    ).toEqual({
      lostFeatureCount: 0,
      circumstancePenalty: 1,
    });
  });

  it("accumulates damage immutably and keeps the item damaged", () => {
    const initial = createEquipmentLifecycleState();
    const first = applyEquipmentLifecycleEvent(
      initial,
      [equipment],
      damageEvent("circumstance-penalty"),
    ).state;
    const second = applyEquipmentLifecycleEvent(
      first,
      [equipment],
      damageEvent("circumstance-penalty"),
    ).state;
    const third = applyEquipmentLifecycleEvent(
      second,
      [equipment],
      damageEvent("feature-loss"),
    ).state;

    expect(getEquipmentDamage(third, "hero-1", equipment.id)).toEqual({
      lostFeatureCount: 1,
      circumstancePenalty: 2,
    });
    expect(initial).toEqual(createEquipmentLifecycleState());
    expect(third.entries[0].condition).toBe("damaged");
  });

  it("treats a legacy damaged entry without details as zero degradation", () => {
    const legacy = {
      entries: [
        {
          participantId: "hero-1",
          assetId: equipment.id,
          condition: "damaged" as const,
        },
      ],
    };

    expect(getEquipmentDamage(legacy, "hero-1", equipment.id)).toEqual({
      lostFeatureCount: 0,
      circumstancePenalty: 0,
    });
    const updated = applyEquipmentLifecycleEvent(
      legacy,
      [equipment],
      damageEvent("feature-loss"),
    ).state;
    expect(getEquipmentDamage(updated, "hero-1", equipment.id)).toEqual({
      lostFeatureCount: 1,
      circumstancePenalty: 0,
    });
  });

  it("does not damage lost or destroyed equipment before replacement", () => {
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
        applyEquipmentLifecycleEvent(
          unavailable,
          [equipment],
          damageEvent("feature-loss"),
        ),
      ).toThrow("equipment must be intact or damaged to record damage");
    }
  });

  it("rejects invalid damage inputs and Devices", () => {
    expect(() =>
      applyEquipmentLifecycleEvent(
        createEquipmentLifecycleState(),
        [equipment],
        {
          ...damageEvent("feature-loss"),
          mode: "invalid" as "feature-loss",
        },
      ),
    ).toThrow("equipment damage mode is invalid");
    expect(() =>
      applyEquipmentLifecycleEvent(
        createEquipmentLifecycleState(),
        [equipment],
        {
          ...damageEvent("feature-loss"),
          source: "invalid" as "damage-resolution",
        },
      ),
    ).toThrow("equipment damage source is invalid");
    expect(() =>
      applyEquipmentLifecycleEvent(
        createEquipmentLifecycleState(),
        [{ ...equipment, id: "device-1", kind: "device" }],
        {
          ...damageEvent("feature-loss"),
          assetId: "device-1",
        },
      ),
    ).toThrow("only equipment can have a lifecycle condition");
  });
});
