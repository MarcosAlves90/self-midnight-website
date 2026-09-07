import {
  findCharacterAsset,
  type CharacterAsset,
} from "../../character-assets";
import { EQUIPMENT_REPAIR_SKILL_ID } from "../../equipment-lifecycle";
import type { SessionState } from "../../session-state";
import type { CharacterSkillCheckRequest } from "../../skill-resolution";
import type { Attribute, Skill } from "@/lib/types/character";
import {
  createEquipmentRepairCheckPlan,
  type EquipmentRepairCheckPlan,
  type EquipmentRepairCheckPlanInput,
} from "../domain/equipment-repair-check-plan";

export interface PrepareEquipmentRepairCheckInput extends Omit<
  EquipmentRepairCheckPlanInput,
  "itemLabel"
> {
  participantId: string;
  assets: readonly CharacterAsset[];
  assetId: string;
  skills: readonly Skill[];
  attributes: readonly Attribute[];
  session?: SessionState;
}

export interface EquipmentRepairCheckPreparation {
  participantId: string;
  assetId: string;
  plan: EquipmentRepairCheckPlan;
  request: CharacterSkillCheckRequest;
}

function assertNonEmpty(
  value: unknown,
  message: string,
): asserts value is string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateInput(input: PrepareEquipmentRepairCheckInput): void {
  if (typeof input !== "object" || input === null) {
    throw new Error("equipment repair preparation input must be an object");
  }
  assertNonEmpty(
    input.participantId,
    "equipment repair participant id must not be empty",
  );
  assertNonEmpty(input.assetId, "equipment repair asset id must not be empty");
}

export function prepareEquipmentRepairCheck(
  input: PrepareEquipmentRepairCheckInput,
): EquipmentRepairCheckPreparation {
  validateInput(input);

  const asset = findCharacterAsset(input.assets, input.assetId);
  if (asset.kind !== "equipment") {
    throw new Error("only equipment can prepare a repair check");
  }

  const plan = createEquipmentRepairCheckPlan({
    itemLabel: asset.name,
    buildDifficulty: input.buildDifficulty,
    buildTimeRank: input.buildTimeRank,
    mode: input.mode,
    ...(input.withoutProperTools === undefined
      ? {}
      : { withoutProperTools: input.withoutProperTools }),
    ...(input.acceleratedTimeRanks === undefined
      ? {}
      : { acceleratedTimeRanks: input.acceleratedTimeRanks }),
  });
  const request: CharacterSkillCheckRequest = {
    skillId: EQUIPMENT_REPAIR_SKILL_ID,
    skills: input.skills,
    attributes: input.attributes,
    target: plan.target,
    modifiers: plan.modifiers,
    ...(input.session === undefined
      ? {}
      : { session: input.session, participantId: input.participantId }),
  };

  return {
    participantId: input.participantId,
    assetId: asset.id,
    plan,
    request,
  };
}
