import {
  findCharacterAsset,
  type CharacterAsset,
} from "../../character-assets";
import {
  EQUIPMENT_REPAIR_SKILL_ID,
  type EquipmentDamageMode,
} from "../../equipment-lifecycle";
import { getReadySessionRepairTool } from "../../character-assets/domain/session-equipment";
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
  "itemLabel" | "multiTool"
> {
  participantId: string;
  assets: readonly CharacterAsset[];
  assetId: string;
  skills: readonly Skill[];
  attributes: readonly Attribute[];
  session?: SessionState;
  juryRigDamageMode?: EquipmentDamageMode;
  /** GM confirmation for this task only; never treats a multi-tool as a full kit. */
  gmAllowsMultiTool?: boolean;
}

export interface EquipmentRepairCheckPreparation {
  participantId: string;
  assetId: string;
  plan: EquipmentRepairCheckPlan;
  request: CharacterSkillCheckRequest;
  juryRigDamageMode?: EquipmentDamageMode;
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
  if (
    input.juryRigDamageMode !== undefined &&
    input.juryRigDamageMode !== "feature-loss" &&
    input.juryRigDamageMode !== "circumstance-penalty"
  ) {
    throw new Error("equipment jury-rig damage mode is invalid");
  }
  if (input.mode === "jury-rigged" && input.juryRigDamageMode === undefined) {
    throw new Error("jury-rigged repair requires a damage mode");
  }
  if (input.mode === "normal" && input.juryRigDamageMode !== undefined) {
    throw new Error("normal repair cannot select a jury-rig damage mode");
  }
}

export function prepareEquipmentRepairCheck(
  input: PrepareEquipmentRepairCheckInput,
): EquipmentRepairCheckPreparation {
  validateInput(input);

  const asset = findCharacterAsset(input.assets, input.assetId);
  if (asset.kind !== "equipment") {
    throw new Error("only equipment can prepare a repair check");
  }

  const tool = input.withoutProperTools === true && input.gmAllowsMultiTool === true
    ? getReadySessionRepairTool(input.session, input.participantId)
    : undefined;
  const plan = createEquipmentRepairCheckPlan({
    itemLabel: asset.name,
    buildDifficulty: input.buildDifficulty,
    buildTimeRank: input.buildTimeRank,
    mode: input.mode,
    ...(tool ? { multiTool: { label: tool.asset.name, penalty: tool.missingToolsPenalty } } : {}),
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
    ...(input.juryRigDamageMode === undefined
      ? {}
      : { juryRigDamageMode: input.juryRigDamageMode }),
  };
}
