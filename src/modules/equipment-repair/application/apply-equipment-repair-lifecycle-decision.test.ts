import { describe, expect, it } from "vitest";

import {
  applyEquipmentLifecycleEvent,
  createEquipmentLifecycleState,
  getEquipmentDamage,
  getEquipmentEffectiveCondition,
  getEquipmentCondition,
} from "../../equipment-lifecycle";
import { resolveCharacterSkillCheck } from "../../skill-resolution";
import {
  createEquipmentRepairLifecycleDecision,
  type EquipmentRepairLifecycleDecision,
} from "./create-equipment-repair-lifecycle-decision";
import {
  prepareEquipmentRepairCheck,
  type EquipmentRepairCheckPreparation,
  type PrepareEquipmentRepairCheckInput,
} from "./prepare-equipment-repair-check";
import { applyEquipmentRepairLifecycleDecision } from "./apply-equipment-repair-lifecycle-decision";

const equipment = {
  id: "equipment-1",
  name: "Motor do jipe",
  kind: "equipment" as const,
  pointCost: 3,
};

const character = {
  skills: [
    {
      id: "TECNOLOGIA",
      name: "Tecnologia",
      attribute: "INT",
      value: 5,
      others: 1,
      onlyTrained: true,
    },
  ],
  attributes: [
    {
      id: "INT",
      name: "Intelecto",
      abbreviation: "INT",
      color: "blue",
      value: 3,
      type: "attribute" as const,
    },
  ],
};

const normalInput = {
  participantId: "hero-1",
  assets: [equipment],
  assetId: equipment.id,
  buildDifficulty: 20,
  buildTimeRank: 12,
  mode: "normal" as const,
  ...character,
};

function prepare(
  overrides: Partial<PrepareEquipmentRepairCheckInput> = {},
): EquipmentRepairCheckPreparation {
  return prepareEquipmentRepairCheck({ ...normalInput, ...overrides });
}

function resolve(
  preparation: EquipmentRepairCheckPreparation,
  d20: number,
): EquipmentRepairLifecycleDecision {
  return createEquipmentRepairLifecycleDecision(preparation, {
    kind: "resolved",
    result: resolveCharacterSkillCheck(preparation.request, () => d20),
  });
}

function damagedState() {
  return applyEquipmentLifecycleEvent(
    createEquipmentLifecycleState(),
    [equipment],
    {
      type: "damage-equipment",
      participantId: "hero-1",
      assetId: equipment.id,
      mode: "feature-loss",
      source: "damage-resolution",
    },
  ).state;
}

describe("applyEquipmentRepairLifecycleDecision", () => {
  it("applies a successful normal repair and clears persistent damage", () => {
    const preparation = prepare();
    const decision = resolve(preparation, 6);
    const state = damagedState();
    const applied = applyEquipmentRepairLifecycleDecision({
      state,
      assets: [equipment],
      decision,
    });

    expect(applied.kind).toBe("applied");
    if (applied.kind !== "applied")
      throw new Error("expected applied decision");
    expect(applied.changed).toBe(true);
    expect(applied.event.type).toBe("repair-equipment");
    expect(getEquipmentCondition(applied.state, "hero-1", equipment.id)).toBe(
      "intact",
    );
    expect(getEquipmentCondition(state, "hero-1", equipment.id)).toBe(
      "damaged",
    );
  });

  it("applies jury-rig without erasing the raw damage", () => {
    const preparation = prepare({
      mode: "jury-rigged",
      buildDifficulty: 25,
      buildTimeRank: 14,
      juryRigDamageMode: "feature-loss",
    });
    const applied = applyEquipmentRepairLifecycleDecision({
      state: damagedState(),
      assets: [equipment],
      decision: resolve(preparation, 12),
    });

    expect(applied.kind).toBe("applied");
    if (applied.kind !== "applied")
      throw new Error("expected applied decision");
    expect(applied.event.type).toBe("jury-rig-equipment");
    expect(getEquipmentDamage(applied.state, "hero-1", equipment.id)).toEqual({
      lostFeatureCount: 1,
      circumstancePenalty: 0,
    });
    expect(
      getEquipmentEffectiveCondition(applied.state, "hero-1", equipment.id),
    ).toBe("intact");
  });

  it("returns no-event with the same state reference for failed checks", () => {
    const preparation = prepare();
    const state = damagedState();
    const applied = applyEquipmentRepairLifecycleDecision({
      state,
      assets: [equipment],
      decision: resolve(preparation, 1),
    });

    expect(applied).toEqual({
      kind: "no-event",
      reason: "check-failed",
      state,
      changed: false,
    });
    expect(applied.state).toBe(state);
  });

  it("delegates lifecycle guards for unavailable equipment", () => {
    const preparation = prepare();
    const state = applyEquipmentLifecycleEvent(
      createEquipmentLifecycleState(),
      [equipment],
      {
        type: "set-equipment-condition",
        participantId: "hero-1",
        assetId: equipment.id,
        condition: "lost",
        source: "gm-adjudication",
      },
    ).state;

    expect(() =>
      applyEquipmentRepairLifecycleDecision({
        state,
        assets: [equipment],
        decision: resolve(preparation, 20),
      }),
    ).toThrow("lost or destroyed equipment needs replacement");
  });
});
