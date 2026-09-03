import {
  executeAttack,
  type AttackExecutionResult,
} from "../../combat-actions";
import type { AttackRequest } from "../../combat-resolution";
import type { D20Roller } from "../../check-resolution";
import type { EncounterActionType, EncounterState } from "../../encounter-state";
import {
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "../../powers";
import type { CheckModifier, CheckTarget } from "../../check-resolution";

export interface PowerAttackRule {
  effectId: string;
  actionType: EncounterActionType;
}

export interface PowerAttackUseRequest {
  power: Power;
  actorId: string;
  targetId: string;
  rule: PowerAttackRule;
  modifiers: readonly CheckModifier[];
  targetDefense: CheckTarget & { kind: "defesa" };
}

export interface PowerAttackUseResult {
  request: PowerAttackUseRequest;
  powerId: string;
  effectId: string;
  effect: PowerEffectProfile;
  execution: AttackExecutionResult;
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
  if (fields.some((field) => !Object.prototype.hasOwnProperty.call(value, field))) {
    throw new Error(message);
  }
}

function validateRequest(request: PowerAttackUseRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power attack use request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "targetId", "rule", "modifiers", "targetDefense"],
    "power attack use request fields must be own properties",
  );
  assertNonEmpty(request.actorId, "power attack actor id must not be empty");
  assertNonEmpty(request.targetId, "power attack target id must not be empty");
  if (typeof request.rule !== "object" || request.rule === null) {
    throw new Error("power attack rule must be an object");
  }
  assertOwnProperties(
    request.rule,
    ["effectId", "actionType"],
    "power attack rule fields must be own properties",
  );
  assertNonEmpty(request.rule.effectId, "power effect id must not be empty");
}

export function executePowerAttack(
  encounter: EncounterState,
  request: PowerAttackUseRequest,
  rollD20?: D20Roller,
): PowerAttackUseResult {
  validateRequest(request);
  const effect = getPowerEffectProfile(request.power, request.rule.effectId);

  const attack: AttackRequest = {
    attackerId: request.actorId,
    targetId: request.targetId,
    effectId: request.rule.effectId,
    modifiers: request.modifiers,
    targetDefense: request.targetDefense,
  };
  const execution = executeAttack(
    encounter,
    { attack, actionType: request.rule.actionType },
    rollD20,
  );

  return {
    request,
    powerId: request.power.id,
    effectId: request.rule.effectId,
    effect,
    execution,
  };
}
