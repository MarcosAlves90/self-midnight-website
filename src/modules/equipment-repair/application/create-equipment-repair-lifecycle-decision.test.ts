import { describe, expect, it } from "vitest";

import type { CharacterSkillCheckOutcome } from "../../skill-resolution";
import { resolveCharacterSkillCheck } from "../../skill-resolution";
import {
  prepareEquipmentRepairCheck,
  type EquipmentRepairCheckPreparation,
} from "./prepare-equipment-repair-check";
import { createEquipmentRepairLifecycleDecision } from "./create-equipment-repair-lifecycle-decision";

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
  assets: [
    {
      id: "equipment-1",
      name: "Motor do jipe",
      kind: "equipment" as const,
      pointCost: 3,
    },
  ],
  assetId: "equipment-1",
  buildDifficulty: 20,
  buildTimeRank: 12,
  mode: "normal" as const,
  ...character,
};

function resolve(
  preparation: EquipmentRepairCheckPreparation,
  d20: number,
): CharacterSkillCheckOutcome {
  return {
    kind: "resolved",
    result: resolveCharacterSkillCheck(preparation.request, () => d20),
  };
}

describe("createEquipmentRepairLifecycleDecision", () => {
  it("creates a normal repair event only after a successful check", () => {
    const preparation = prepareEquipmentRepairCheck(normalInput);

    expect(
      createEquipmentRepairLifecycleDecision(
        preparation,
        resolve(preparation, 6),
      ),
    ).toEqual({
      kind: "event",
      event: {
        type: "repair-equipment",
        participantId: "hero-1",
        assetId: "equipment-1",
        check: { skillId: "TECNOLOGIA", outcome: "success" },
        source: "technology-check",
      },
    });
  });

  it("creates a jury-rig event with the explicitly selected damaged mode", () => {
    const preparation = prepareEquipmentRepairCheck({
      ...normalInput,
      mode: "jury-rigged",
      buildDifficulty: 25,
      buildTimeRank: 14,
      juryRigDamageMode: "circumstance-penalty",
    });

    expect(
      createEquipmentRepairLifecycleDecision(
        preparation,
        resolve(preparation, 12),
      ),
    ).toEqual({
      kind: "event",
      event: {
        type: "jury-rig-equipment",
        participantId: "hero-1",
        assetId: "equipment-1",
        mode: "circumstance-penalty",
        check: { skillId: "TECNOLOGIA", outcome: "success" },
        source: "technology-check",
      },
    });
  });

  it("preserves a failed resolved check as no-event", () => {
    const preparation = prepareEquipmentRepairCheck(normalInput);

    expect(
      createEquipmentRepairLifecycleDecision(
        preparation,
        resolve(preparation, 1),
      ),
    ).toEqual({ kind: "no-event", reason: "check-failed" });
  });

  it("preserves an automatic failure as no-event", () => {
    const preparation = prepareEquipmentRepairCheck(normalInput);
    const automaticFailure: CharacterSkillCheckOutcome = {
      kind: "automatic-failure",
      request: preparation.request,
      skill: {
        skillId: "TECNOLOGIA",
        modifiers: preparation.plan.modifiers,
        target: preparation.plan.target,
      },
      requiredAbilityId: "INT",
      outcome: "failure",
      explanation: "falha automática",
    };

    expect(
      createEquipmentRepairLifecycleDecision(preparation, automaticFailure),
    ).toEqual({ kind: "no-event", reason: "automatic-failure" });
  });

  it("rejects a jury-rig preparation without an explicit damage mode", () => {
    expect(() =>
      prepareEquipmentRepairCheck({
        ...normalInput,
        mode: "jury-rigged",
      }),
    ).toThrow("jury-rigged repair requires a damage mode");
  });

  it("rejects a result whose request does not match the preparation", () => {
    const preparation = prepareEquipmentRepairCheck(normalInput);
    const otherPreparation = prepareEquipmentRepairCheck({
      ...normalInput,
      buildDifficulty: 25,
    });

    expect(() =>
      createEquipmentRepairLifecycleDecision(
        preparation,
        resolve(otherPreparation, 20),
      ),
    ).toThrow("equipment repair result does not match preparation");
  });
});
