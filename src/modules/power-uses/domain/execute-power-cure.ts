import type {
  CheckModifier,
  D20Roller,
  ResolutionResult,
} from "../../check-resolution";
import { rollCheck } from "../../check-resolution";
import { consumeEncounterAction } from "../../combat-actions";
import type {
  EncounterActionType,
  EncounterEvent,
  EncounterState,
} from "../../encounter-state";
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
  type TemporaryModifier,
} from "../../session-state";

const CURE_EFFECT_ID = "cura";
const CURE_DIFFICULTY = {
  label: "CD de Cura",
  value: 10,
  kind: "cd" as const,
};
const DAMAGE_RESISTANCE_SOURCE = "damage-resistance";
const DAMAGE_CONDITION_ORDER = [
  "moribundo",
  "incapacitado",
  "abatido",
  "tonto",
] as const;
const CURE_ACTION_TYPES: readonly EncounterActionType[] = [
  "standard",
  "move",
  "free",
];

type DamageConditionId = (typeof DAMAGE_CONDITION_ORDER)[number];

export interface PowerCureRule {
  effectId: string;
  actionType: EncounterActionType;
}

export interface PowerCureUseRequest {
  power: Power;
  actorId: string;
  targetId: string;
  rule: PowerCureRule;
  modifiers: readonly CheckModifier[];
}

export interface PowerCureUseResult {
  request: PowerCureUseRequest;
  powerId: string;
  effectId: string;
  effect: PowerEffectProfile;
  resolution: ResolutionResult;
  encounter: EncounterState;
  action: EncounterEvent;
  session: SessionState;
  events: readonly SessionEvent[];
  healed: number;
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

function validateRequest(request: PowerCureUseRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power cure use request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "targetId", "rule", "modifiers"],
    "power cure use request fields must be own properties",
  );
  assertNonEmpty(request.actorId, "power cure actor id must not be empty");
  assertNonEmpty(request.targetId, "power cure target id must not be empty");
  if (typeof request.rule !== "object" || request.rule === null) {
    throw new Error("power cure rule must be an object");
  }
  assertOwnProperties(
    request.rule,
    ["effectId", "actionType"],
    "power cure rule fields must be own properties",
  );
  assertNonEmpty(request.rule.effectId, "power effect id must not be empty");
  if (!CURE_ACTION_TYPES.includes(request.rule.actionType)) {
    throw new Error("power cure action type is invalid");
  }
  if (!Array.isArray(request.modifiers)) {
    throw new Error("power cure modifiers must be a list");
  }
}

function hasParticipant(session: SessionState, participantId: string): boolean {
  return Object.prototype.hasOwnProperty.call(
    session.participants,
    participantId,
  );
}

function getDamageConditions(
  session: SessionState,
  participantId: string,
): readonly ConditionInstance[] {
  const conditions = session.participants[participantId]?.conditions ?? [];
  return [...conditions]
    .filter((condition) =>
      DAMAGE_CONDITION_ORDER.includes(
        condition.conditionId as DamageConditionId,
      ),
    )
    .filter((condition) => condition.conditionId !== "morto")
    .sort(
      (left, right) =>
        DAMAGE_CONDITION_ORDER.indexOf(left.conditionId as DamageConditionId) -
        DAMAGE_CONDITION_ORDER.indexOf(right.conditionId as DamageConditionId),
    );
}

function isDamageResistancePenalty(modifier: TemporaryModifier): boolean {
  return (
    modifier.source === DAMAGE_RESISTANCE_SOURCE &&
    modifier.value === -1 &&
    (modifier.appliesTo === undefined ||
      modifier.appliesTo.includes("salvamento"))
  );
}

function getDamageResistancePenalties(
  session: SessionState,
  participantId: string,
): readonly TemporaryModifier[] {
  return (session.participants[participantId]?.temporaryModifiers ?? []).filter(
    isDamageResistancePenalty,
  );
}

function hasRecoverableDamage(
  session: SessionState,
  participantId: string,
): boolean {
  return (
    getDamageConditions(session, participantId).length > 0 ||
    getDamageResistancePenalties(session, participantId).length > 0
  );
}

function removeConditionEvent(condition: ConditionInstance): SessionEvent {
  return {
    type: "remove-condition",
    participantId: condition.participantId,
    conditionInstanceId: condition.id,
  };
}

function removeModifierEvent(modifier: TemporaryModifier): SessionEvent {
  return {
    type: "remove-temporary-modifier",
    participantId: modifier.participantId,
    modifierId: modifier.id,
  };
}

export function executePowerCure(
  encounter: EncounterState,
  session: SessionState,
  request: PowerCureUseRequest,
  rollD20?: D20Roller,
): PowerCureUseResult {
  validateRequest(request);
  const effect = getPowerEffectProfile(request.power, request.rule.effectId);
  if (effect.effectId !== CURE_EFFECT_ID) {
    throw new Error("power cure must use cura effect");
  }
  if (!hasParticipant(session, request.actorId)) {
    throw new Error("power cure actor must be a session participant");
  }
  if (!hasParticipant(session, request.targetId)) {
    throw new Error("power cure target must be a session participant");
  }
  if (!hasRecoverableDamage(session, request.targetId)) {
    throw new Error("power cure target has no recoverable damage");
  }

  const resolution = rollCheck(
    {
      kind: "pericia",
      modifiers: [{ label: "Cura", value: effect.rank }, ...request.modifiers],
      target: CURE_DIFFICULTY,
    },
    rollD20,
  );
  const consumed = consumeEncounterAction(
    encounter,
    request.actorId,
    request.rule.actionType,
  );

  if (resolution.outcome === "failure") {
    return {
      request,
      powerId: request.power.id,
      effectId: effect.effectId,
      effect,
      resolution,
      encounter: consumed.encounter,
      action: consumed.action,
      session,
      events: [],
      healed: 0,
    };
  }

  let remaining = resolution.degree;
  let nextSession = session;
  const events: SessionEvent[] = [];
  const damageConditions = getDamageConditions(session, request.targetId);
  for (const condition of damageConditions) {
    if (remaining <= 0) break;
    const event = removeConditionEvent(condition);
    const applied = applySessionEvent(nextSession, event);
    if (!applied.changed) continue;
    nextSession = applied.state;
    events.push(event);
    remaining -= 1;
  }

  if (remaining > 0) {
    const penalties = getDamageResistancePenalties(session, request.targetId);
    for (const modifier of penalties) {
      if (remaining <= 0) break;
      const event = removeModifierEvent(modifier);
      const applied = applySessionEvent(nextSession, event);
      if (!applied.changed) continue;
      nextSession = applied.state;
      events.push(event);
      remaining -= 1;
    }
  }

  return {
    request,
    powerId: request.power.id,
    effectId: effect.effectId,
    effect,
    resolution,
    encounter: consumed.encounter,
    action: consumed.action,
    session: nextSession,
    events,
    healed: events.length,
  };
}
