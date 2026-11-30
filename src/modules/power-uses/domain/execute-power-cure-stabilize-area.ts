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
import { hasPowerCureStabilizeExtra } from "./execute-power-cure-stabilize";
import type { PowerCureRule } from "./execute-power-cure";
import {
  assertPowerTargetCanBeUsedOnObject,
  hasPowerModifier,
} from "./power-object-target";

const CURE_EFFECT_ID = "cura";
const AREA_MODIFIER_ID = "area";
const CURE_ACTION_TYPES: readonly EncounterActionType[] = [
  "standard",
  "move",
  "free",
];

export interface PowerCureStabilizeAreaUseRequest {
  power: Power;
  actorId: string;
  targetIds: readonly string[];
  rule: PowerCureRule;
}

export interface PowerCureStabilizeAreaUseResult {
  request: PowerCureStabilizeAreaUseRequest;
  powerId: string;
  effectId: string;
  effect: PowerEffectProfile;
  encounter: EncounterState;
  action: EncounterEvent;
  session: SessionState;
  events: readonly SessionEvent[];
  status: "stabilized";
  automatic: true;
  stabilized: number;
  stabilizedByTarget: Readonly<Record<string, boolean>>;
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

function validateRequest(request: PowerCureStabilizeAreaUseRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power cure stabilize area request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "targetIds", "rule"],
    "power cure stabilize area request fields must be own properties",
  );
  assertNonEmpty(
    request.actorId,
    "power cure stabilize area actor id must not be empty",
  );
  if (!Array.isArray(request.targetIds) || request.targetIds.length === 0) {
    throw new Error("power cure stabilize area target ids must not be empty");
  }
  const targets = new Set<string>();
  for (const targetId of request.targetIds) {
    assertNonEmpty(
      targetId,
      "power cure stabilize area target id must not be empty",
    );
    if (targets.has(targetId)) {
      throw new Error("power cure stabilize area target ids must be unique");
    }
    targets.add(targetId);
  }
  if (typeof request.rule !== "object" || request.rule === null) {
    throw new Error("power cure stabilize area rule must be an object");
  }
  assertOwnProperties(
    request.rule,
    ["effectId", "actionType"],
    "power cure stabilize area rule fields must be own properties",
  );
  assertNonEmpty(
    request.rule.effectId,
    "power cure stabilize area effect id must not be empty",
  );
  if (!CURE_ACTION_TYPES.includes(request.rule.actionType)) {
    throw new Error("power cure stabilize area action type is invalid");
  }
}

function hasParticipant(session: SessionState, participantId: string): boolean {
  return Object.prototype.hasOwnProperty.call(
    session.participants,
    participantId,
  );
}

function hasPowerAreaExtra(power: Power, effectId: string): boolean {
  return hasPowerModifier(power, effectId, AREA_MODIFIER_ID);
}

function getMoribundCondition(
  session: SessionState,
  participantId: string,
): ConditionInstance | undefined {
  return session.participants[participantId]?.conditions.find(
    (condition) => condition.conditionId === "moribundo",
  );
}

export function executePowerCureStabilizeArea(
  encounter: EncounterState,
  session: SessionState,
  request: PowerCureStabilizeAreaUseRequest,
): PowerCureStabilizeAreaUseResult {
  validateRequest(request);
  const effect = getPowerEffectProfile(request.power, request.rule.effectId);
  if (effect.effectId !== CURE_EFFECT_ID) {
    throw new Error("power cure stabilize area must use cura effect");
  }
  if (!hasPowerAreaExtra(request.power, request.rule.effectId)) {
    throw new Error("power cure stabilize area requires area modifier");
  }
  if (!hasPowerCureStabilizeExtra(request.power, request.rule.effectId)) {
    throw new Error("power cure stabilize area requires estabilizar modifier");
  }
  if (!hasParticipant(session, request.actorId)) {
    throw new Error(
      "power cure stabilize area actor must be a session participant",
    );
  }

  const conditionsByTarget = request.targetIds.map((targetId) => {
    if (!hasParticipant(session, targetId)) {
      throw new Error(
        "power cure stabilize area target must be a session participant",
      );
    }
    assertPowerTargetCanBeUsedOnObject(
      session,
      request.power,
      request.rule.effectId,
      targetId,
      "power cure stabilize area requires afeta-objetos for object target",
      "power cure stabilize area affects only objects",
    );
    return [targetId, hasEnvironmentalAirRestriction(session, targetId) ? undefined : getMoribundCondition(session, targetId)] as const;
  });
  if (!conditionsByTarget.some(([, condition]) => condition !== undefined)) {
    throw new Error("power cure stabilize area has no moribundo target");
  }

  const consumed = consumeEncounterCureAction(
    encounter,
    request.actorId,
    request.rule.actionType,
  );
  let nextSession = session;
  const events: SessionEvent[] = [];
  const stabilizedByTarget: Record<string, boolean> = {};
  let stabilized = 0;

  for (const [targetId, condition] of conditionsByTarget) {
    if (condition === undefined) {
      stabilizedByTarget[targetId] = false;
      continue;
    }
    const event: Extract<SessionEvent, { type: "remove-condition" }> = {
      type: "remove-condition",
      participantId: targetId,
      conditionInstanceId: condition.id,
    };
    nextSession = applySessionEvent(nextSession, event).state;
    events.push(event);
    stabilizedByTarget[targetId] = true;
    stabilized += 1;
  }

  return {
    request,
    powerId: request.power.id,
    effectId: effect.effectId,
    effect,
    encounter: consumed.encounter,
    action: consumed.action,
    session: nextSession,
    events,
    status: "stabilized",
    automatic: true,
    stabilized,
    stabilizedByTarget,
  };
}
