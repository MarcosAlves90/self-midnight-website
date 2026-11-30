import { assertIndividualOffensiveUseAvailable } from "@/modules/powers/domain/linked-offensive-profile";
import type { D20Roller } from "../../check-resolution";
import {
  validateEncounterActionNature,
  type EncounterActionNature,
  type EncounterActionType,
  type EncounterReactionTrigger,
  type EncounterState,
} from "../../encounter-state";
import {
  executeSavingThrow,
  type SavingThrowExecutionResult,
} from "../../combat-actions";
import type {
  SavingThrowKind,
  SavingThrowRequest,
} from "../../combat-resolution";
import type { CheckModifier, CheckTarget } from "../../check-resolution";
import type { SessionState } from "../../session-state";
import {
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "../../powers";
import { getPowerSavingThrowDifficulty } from "./power-saving-difficulty";
import { assertPowerReactionTriggerMatches } from "./validate-power-reaction-trigger";
import { assertPowerReactionActionMatches } from "./validate-power-reaction-action";

export interface PowerSavingThrowRule {
  effectId: string;
  actionType: EncounterActionType;
  save: SavingThrowKind;
  reactionTrigger?: EncounterReactionTrigger;
}

export interface PowerSavingThrowUseRequest {
  power: Power;
  actorId: string;
  targetId: string;
  rule: PowerSavingThrowRule;
  modifiers: readonly CheckModifier[];
  difficulty?: CheckTarget & { kind: "cd" };
  actionNature?: EncounterActionNature;
}

export interface PowerSavingThrowUseResult {
  request: PowerSavingThrowUseRequest;
  powerId: string;
  effectId: string;
  effect: PowerEffectProfile;
  execution: SavingThrowExecutionResult;
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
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

export function validatePowerSavingThrowRequest(
  request: PowerSavingThrowUseRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power saving throw use request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "targetId", "rule", "modifiers"],
    "power saving throw use request fields must be own properties",
  );
  if (
    !Object.prototype.hasOwnProperty.call(request, "difficulty") &&
    "difficulty" in request
  ) {
    throw new Error(
      "power saving throw use request fields must be own properties",
    );
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "actionNature") &&
    "actionNature" in request
  ) {
    throw new Error(
      "power saving throw use request fields must be own properties",
    );
  }
  validateEncounterActionNature(
    request.actionNature,
    "power saving throw action nature is invalid",
  );
  assertNonEmpty(
    request.actorId,
    "power saving throw actor id must not be empty",
  );
  assertNonEmpty(
    request.targetId,
    "power saving throw target id must not be empty",
  );
  if (typeof request.rule !== "object" || request.rule === null) {
    throw new Error("power saving throw rule must be an object");
  }
  assertOwnProperties(
    request.rule,
    ["effectId", "actionType", "save"],
    "power saving throw rule fields must be own properties",
  );
  if (
    !Object.prototype.hasOwnProperty.call(request.rule, "reactionTrigger") &&
    "reactionTrigger" in request.rule
  ) {
    throw new Error("power saving throw rule fields must be own properties");
  }
  assertNonEmpty(request.rule.effectId, "power effect id must not be empty");
}

export function getPowerSavingThrowEffect(
  request: PowerSavingThrowUseRequest,
): PowerEffectProfile {
  validatePowerSavingThrowRequest(request);
  assertIndividualOffensiveUseAvailable(request.power);
  const effect = getPowerEffectProfile(request.power, request.rule.effectId);
  assertPowerReactionActionMatches(effect, request.rule.actionType);
  if (request.rule.actionType === "reaction") {
    assertPowerReactionTriggerMatches(effect, request.rule.reactionTrigger);
  }
  return effect;
}

export function createPowerSavingThrowRequest(
  request: PowerSavingThrowUseRequest,
  effect: PowerEffectProfile,
): SavingThrowRequest {
  return {
    attackerId: request.actorId,
    targetId: request.targetId,
    effectId: request.rule.effectId,
    save: request.rule.save,
    modifiers: request.modifiers,
    difficulty:
      request.difficulty ?? getPowerSavingThrowDifficulty(effect.rank),
  };
}

export function executePowerSavingThrow(
  encounter: EncounterState,
  request: PowerSavingThrowUseRequest,
  rollD20?: D20Roller,
  session?: SessionState,
): PowerSavingThrowUseResult {
  const effect = getPowerSavingThrowEffect(request);
  const savingThrow = createPowerSavingThrowRequest(request, effect);
  const execution = executeSavingThrow(
    encounter,
    {
      savingThrow,
      actionType: request.rule.actionType,
      ...(request.actionNature === undefined
        ? {}
        : { actionNature: request.actionNature }),
      ...(request.rule.reactionTrigger === undefined
        ? {}
        : { reactionTrigger: request.rule.reactionTrigger }),
    },
    rollD20,
    session,
  );

  return {
    request,
    powerId: request.power.id,
    effectId: request.rule.effectId,
    effect,
    execution,
  };
}
