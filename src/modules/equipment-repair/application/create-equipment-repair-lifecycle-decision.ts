import {
  EQUIPMENT_REPAIR_SKILL_ID,
  type EquipmentLifecycleEvent,
} from "../../equipment-lifecycle";
import type { CharacterSkillCheckOutcome } from "../../skill-resolution";
import type { EquipmentRepairCheckPreparation } from "./prepare-equipment-repair-check";

export type EquipmentRepairLifecycleEvent =
  | Extract<EquipmentLifecycleEvent, { type: "repair-equipment" }>
  | Extract<EquipmentLifecycleEvent, { type: "jury-rig-equipment" }>;

export type EquipmentRepairLifecycleDecision =
  | { kind: "event"; event: EquipmentRepairLifecycleEvent }
  | { kind: "no-event"; reason: "check-failed" | "automatic-failure" };

function assertMatchingRequest(
  preparation: EquipmentRepairCheckPreparation,
  outcome: CharacterSkillCheckOutcome,
): void {
  const request =
    outcome.kind === "resolved" ? outcome.result.request : outcome.request;
  if (request !== preparation.request) {
    throw new Error("equipment repair result does not match preparation");
  }
}

export function createEquipmentRepairLifecycleDecision(
  preparation: EquipmentRepairCheckPreparation,
  outcome: CharacterSkillCheckOutcome,
): EquipmentRepairLifecycleDecision {
  assertMatchingRequest(preparation, outcome);

  if (outcome.kind === "automatic-failure") {
    return { kind: "no-event", reason: "automatic-failure" };
  }

  if (outcome.result.skill.check.outcome !== "success") {
    return { kind: "no-event", reason: "check-failed" };
  }

  const check = {
    skillId: EQUIPMENT_REPAIR_SKILL_ID,
    outcome: "success" as const,
  };
  if (preparation.plan.mode === "normal") {
    return {
      kind: "event",
      event: {
        type: "repair-equipment",
        participantId: preparation.participantId,
        assetId: preparation.assetId,
        check,
        source: "technology-check",
      },
    };
  }

  if (preparation.juryRigDamageMode === undefined) {
    throw new Error("jury-rig preparation is missing a damage mode");
  }
  return {
    kind: "event",
    event: {
      type: "jury-rig-equipment",
      participantId: preparation.participantId,
      assetId: preparation.assetId,
      mode: preparation.juryRigDamageMode,
      check,
      source: "technology-check",
    },
  };
}
