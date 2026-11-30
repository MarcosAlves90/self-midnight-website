import { hasEnvironmentalAirRestriction } from "@/modules/session-state/domain/air-restriction";
import type {
  EncounterActionType,
  EncounterEvent,
  EncounterState,
} from "../../encounter-state";
import { consumeEncounterCureAction } from "../../combat-actions";
import {
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "../../powers";
import {
  applySessionEvent,
  type ConditionInstance,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import type { PowerCureRule } from "./execute-power-cure";
import {
  assertPowerTargetCanBeUsedOnObject,
  hasPowerModifier,
} from "./power-object-target";

const CURE_EFFECT_ID = "cura";
const STABILIZE_MODIFIER_ID = "estabilizar";
const EMPATHETIC_MODIFIER_ID = "empatico";
const CURE_ACTION_TYPES: readonly EncounterActionType[] = [
  "standard",
  "move",
  "free",
];

export interface PowerCureStabilizeUseRequest {
  power: Power;
  actorId: string;
  targetId: string;
  rule: PowerCureRule;
}

export interface PowerCureStabilizeUseResult {
  request: PowerCureStabilizeUseRequest;
  powerId: string;
  effectId: string;
  effect: PowerEffectProfile;
  encounter: EncounterState;
  action: EncounterEvent;
  session: SessionState;
  events: readonly SessionEvent[];
  status: "stabilized";
  automatic: true;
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

function validateRequest(request: PowerCureStabilizeUseRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power cure stabilize request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "targetId", "rule"],
    "power cure stabilize request fields must be own properties",
  );
  assertNonEmpty(
    request.actorId,
    "power cure stabilize actor id must not be empty",
  );
  assertNonEmpty(
    request.targetId,
    "power cure stabilize target id must not be empty",
  );
  if (typeof request.rule !== "object" || request.rule === null) {
    throw new Error("power cure stabilize rule must be an object");
  }
  assertOwnProperties(
    request.rule,
    ["effectId", "actionType"],
    "power cure stabilize rule fields must be own properties",
  );
  assertNonEmpty(request.rule.effectId, "power effect id must not be empty");
  if (!CURE_ACTION_TYPES.includes(request.rule.actionType)) {
    throw new Error("power cure stabilize action type is invalid");
  }
}

function hasParticipant(session: SessionState, participantId: string): boolean {
  return Object.prototype.hasOwnProperty.call(
    session.participants,
    participantId,
  );
}

export function hasPowerCureStabilizeExtra(
  power: Power,
  effectId: string,
): boolean {
  return hasPowerModifier(power, effectId, STABILIZE_MODIFIER_ID);
}

function hasPowerCureEmpatheticExtra(power: Power, effectId: string): boolean {
  return power.modifiers.some((modifier) => {
    if (modifier.modifierId !== EMPATHETIC_MODIFIER_ID) return false;
    const appliesTo = modifier.appliesTo ?? modifier.modifier.appliesTo;
    return appliesTo === undefined || appliesTo.includes(effectId);
  });
}

function getMoribundCondition(
  session: SessionState,
  participantId: string,
): ConditionInstance {
  if (hasEnvironmentalAirRestriction(session, participantId))
    throw new Error("O alvo precisa voltar a respirar antes de ser estabilizado.");
  const condition = session.participants[participantId]?.conditions.find(
    (candidate) => candidate.conditionId === "moribundo",
  );
  if (condition === undefined) {
    throw new Error("power cure stabilize target must have moribundo");
  }
  return condition;
}

export function executePowerCureStabilize(
  encounter: EncounterState,
  session: SessionState,
  request: PowerCureStabilizeUseRequest,
): PowerCureStabilizeUseResult {
  validateRequest(request);
  const effect = getPowerEffectProfile(request.power, request.rule.effectId);
  if (effect.effectId !== CURE_EFFECT_ID) {
    throw new Error("power cure stabilize must use cura effect");
  }
  if (!hasPowerCureStabilizeExtra(request.power, request.rule.effectId)) {
    throw new Error("power cure stabilize requires estabilizar modifier");
  }
  if (hasPowerCureEmpatheticExtra(request.power, request.rule.effectId)) {
    throw new Error("power cure empathetic combination is unsupported");
  }
  if (!hasParticipant(session, request.actorId)) {
    throw new Error("power cure stabilize actor must be a session participant");
  }
  if (!hasParticipant(session, request.targetId)) {
    throw new Error(
      "power cure stabilize target must be a session participant",
    );
  }
  assertPowerTargetCanBeUsedOnObject(
    session,
    request.power,
    request.rule.effectId,
    request.targetId,
    "power cure stabilize requires afeta-objetos for object target",
    "power cure stabilize affects only objects",
  );
  const condition = getMoribundCondition(session, request.targetId);
  const consumed = consumeEncounterCureAction(
    encounter,
    request.actorId,
    request.rule.actionType,
  );
  const event: Extract<SessionEvent, { type: "remove-condition" }> = {
    type: "remove-condition",
    participantId: condition.participantId,
    conditionInstanceId: condition.id,
  };
  const removed = applySessionEvent(session, event);

  return {
    request,
    powerId: request.power.id,
    effectId: effect.effectId,
    effect,
    encounter: consumed.encounter,
    action: consumed.action,
    session: removed.state,
    events: [event],
    status: "stabilized",
    automatic: true,
  };
}
