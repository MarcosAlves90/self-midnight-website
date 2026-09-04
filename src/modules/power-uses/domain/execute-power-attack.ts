import {
  executeAttack,
  type AttackExecutionResult,
} from "../../combat-actions";
import type {
  AttackRequest,
  AttackTarget,
  DefenselessAttackMode,
} from "../../combat-resolution";
import type { D20Roller } from "../../check-resolution";
import type {
  EncounterActionType,
  EncounterReactionTrigger,
  EncounterState,
} from "../../encounter-state";
import {
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "../../powers";
import type { CheckModifier } from "../../check-resolution";
import type { SessionState } from "../../session-state";
import { assertPowerReactionTriggerMatches } from "./validate-power-reaction-trigger";

export interface PowerAttackRule {
  effectId: string;
  actionType: EncounterActionType;
  defenselessMode?: DefenselessAttackMode;
  reactionTrigger?: EncounterReactionTrigger;
  reactionTriggerId?: string;
}

export interface PowerAttackUseRequest {
  power: Power;
  actorId: string;
  targetId: string;
  rule: PowerAttackRule;
  modifiers: readonly CheckModifier[];
  targetDefense: AttackTarget;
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
  if (
    fields.some((field) => !Object.prototype.hasOwnProperty.call(value, field))
  ) {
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
  if (
    !Object.prototype.hasOwnProperty.call(request.rule, "defenselessMode") &&
    "defenselessMode" in request.rule
  ) {
    throw new Error("power attack rule fields must be own properties");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request.rule, "reactionTrigger") &&
    "reactionTrigger" in request.rule
  ) {
    throw new Error("power attack rule fields must be own properties");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request.rule, "reactionTriggerId") &&
    "reactionTriggerId" in request.rule
  ) {
    throw new Error("power attack rule fields must be own properties");
  }
  assertNonEmpty(request.rule.effectId, "power effect id must not be empty");
  if (request.rule.reactionTriggerId !== undefined) {
    assertNonEmpty(
      request.rule.reactionTriggerId,
      "power attack reaction trigger id must not be empty",
    );
  }
  if (
    request.rule.defenselessMode !== undefined &&
    request.rule.defenselessMode !== "routine" &&
    request.rule.defenselessMode !== "normal"
  ) {
    throw new Error("power attack defenseless mode is invalid");
  }
}

export function executePowerAttack(
  encounter: EncounterState,
  request: PowerAttackUseRequest,
  rollD20?: D20Roller,
  session?: SessionState,
): PowerAttackUseResult {
  validateRequest(request);
  const effect = getPowerEffectProfile(request.power, request.rule.effectId);
  if (request.rule.actionType === "reaction") {
    assertPowerReactionTriggerMatches(effect, request.rule.reactionTrigger);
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
    {
      attack,
      actionType: request.rule.actionType,
      ...(request.rule.defenselessMode === undefined
        ? {}
        : { defenselessMode: request.rule.defenselessMode }),
      ...(request.rule.reactionTrigger === undefined
        ? {}
        : { reactionTrigger: request.rule.reactionTrigger }),
      ...(request.rule.reactionTriggerId === undefined
        ? {}
        : { reactionTriggerId: request.rule.reactionTriggerId }),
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
