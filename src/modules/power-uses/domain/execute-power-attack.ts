import {
  executeAttack,
  type AttackExecutionResult,
} from "../../combat-actions";
import type { AttackRequest } from "../../combat-resolution";
import type { D20Roller } from "../../check-resolution";
import type { EncounterActionType, EncounterState } from "../../encounter-state";
import type { Power } from "../../powers";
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

function validatePower(power: Power): void {
  if (typeof power !== "object" || power === null) {
    throw new Error("power must be an object");
  }
  assertOwnProperties(power, ["id", "effects"], "power fields must be own properties");
  assertNonEmpty(power.id, "power id must not be empty");
  if (!Array.isArray(power.effects)) {
    throw new Error("power effects must be a list");
  }

  const effectIds = new Set<string>();
  for (const effect of power.effects) {
    if (typeof effect !== "object" || effect === null) {
      throw new Error("power effect must be an object");
    }
    assertOwnProperties(effect, ["id"], "power effect fields must be own properties");
    assertNonEmpty(effect.id, "power effect id must not be empty");
    if (effectIds.has(effect.id)) {
      throw new Error("power effect id must be unique");
    }
    effectIds.add(effect.id);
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
  validatePower(request.power);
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
  if (!request.power.effects.some((effect) => effect.id === request.rule.effectId)) {
    throw new Error("power effect was not found");
  }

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
    execution,
  };
}
