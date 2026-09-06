import { consumeEncounterAction } from "../../combat-actions";
import type { EncounterEvent, EncounterState } from "../../encounter-state";
import {
  applySessionEvent,
  type ConditionInstance,
  type SessionEvent,
  type SessionState,
  type TemporaryModifier,
  type WeakenedTrait,
} from "../../session-state";
import {
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "../../powers";
import {
  assertPowerTargetCanBeUsedOnObject,
  hasPowerModifier,
} from "./power-object-target";

const REVERSIBLE_MODIFIER_ID = "reversivel";

export interface PowerReversibleRule {
  effectId: string;
}

export interface PowerReversibleUseRequest {
  power: Power;
  actorId: string;
  targetId: string;
  rule: PowerReversibleRule;
  targetInRange: boolean;
}

export interface PowerReversibleUseResult {
  request: PowerReversibleUseRequest;
  powerId: string;
  effectId: string;
  effect: PowerEffectProfile;
  encounter: EncounterState;
  action: EncounterEvent;
  session: SessionState;
  events: readonly SessionEvent[];
  removedConditions: readonly ConditionInstance[];
  removedWeakenedTraits: readonly WeakenedTrait[];
  removedTemporaryModifiers: readonly TemporaryModifier[];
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

function validateRequest(request: PowerReversibleUseRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power reversible request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "targetId", "rule", "targetInRange"],
    "power reversible request fields must be own properties",
  );
  assertNonEmpty(
    request.actorId,
    "power reversible actor id must not be empty",
  );
  assertNonEmpty(
    request.targetId,
    "power reversible target id must not be empty",
  );
  if (typeof request.rule !== "object" || request.rule === null) {
    throw new Error("power reversible rule must be an object");
  }
  assertOwnProperties(
    request.rule,
    ["effectId"],
    "power reversible rule fields must be own properties",
  );
  assertNonEmpty(request.rule.effectId, "power effect id must not be empty");
  if (request.targetInRange !== true) {
    throw new Error("reversible target must be within effect range");
  }
}

function hasParticipant(session: SessionState, participantId: string): boolean {
  return Object.prototype.hasOwnProperty.call(
    session.participants,
    participantId,
  );
}

function getEffectSource(powerId: string, effectId: string): string {
  return `power:${powerId}:effect:${effectId}`;
}

function getTrackedConsequences(
  session: SessionState,
  targetId: string,
  effectSource: string,
): {
  conditions: readonly ConditionInstance[];
  weakenedTraits: readonly WeakenedTrait[];
  temporaryModifiers: readonly TemporaryModifier[];
} {
  const participant = session.participants[targetId];
  return {
    conditions: (participant?.conditions ?? []).filter(
      (condition) =>
        condition.source === effectSource ||
        condition.effectSource === effectSource,
    ),
    weakenedTraits: (participant?.weakenedTraits ?? []).filter(
      (weakenedTrait) => weakenedTrait.source === effectSource,
    ),
    temporaryModifiers: (participant?.temporaryModifiers ?? []).filter(
      (modifier) => modifier.effectSource === effectSource,
    ),
  };
}

export function executePowerReversible(
  encounter: EncounterState,
  session: SessionState,
  request: PowerReversibleUseRequest,
): PowerReversibleUseResult {
  validateRequest(request);
  const effect = getPowerEffectProfile(request.power, request.rule.effectId);
  if (
    !hasPowerModifier(
      request.power,
      request.rule.effectId,
      REVERSIBLE_MODIFIER_ID,
    )
  ) {
    throw new Error("power reversible requires reversivel modifier");
  }
  if (!hasParticipant(session, request.actorId)) {
    throw new Error("power reversible actor must be a session participant");
  }
  if (!hasParticipant(session, request.targetId)) {
    throw new Error("power reversible target must be a session participant");
  }
  assertPowerTargetCanBeUsedOnObject(
    session,
    request.power,
    request.rule.effectId,
    request.targetId,
    "power reversible requires afeta-objetos for object target",
    "power reversible affects only objects",
  );

  const tracked = getTrackedConsequences(
    session,
    request.targetId,
    getEffectSource(request.power.id, request.rule.effectId),
  );
  if (
    tracked.conditions.length === 0 &&
    tracked.weakenedTraits.length === 0 &&
    tracked.temporaryModifiers.length === 0
  ) {
    throw new Error("reversible target has no tracked consequence");
  }

  const consumed = consumeEncounterAction(
    encounter,
    request.actorId,
    "free",
    session,
  );
  let nextSession = session;
  const events: SessionEvent[] = [];

  for (const condition of tracked.conditions) {
    const event: Extract<SessionEvent, { type: "remove-condition" }> = {
      type: "remove-condition",
      participantId: request.targetId,
      conditionInstanceId: condition.id,
    };
    const removed = applySessionEvent(nextSession, event);
    nextSession = removed.state;
    if (removed.changed) events.push(event);
  }
  for (const weakenedTrait of tracked.weakenedTraits) {
    const event: Extract<SessionEvent, { type: "remove-weakened-trait" }> = {
      type: "remove-weakened-trait",
      participantId: request.targetId,
      weakenedTraitId: weakenedTrait.id,
    };
    const removed = applySessionEvent(nextSession, event);
    nextSession = removed.state;
    if (removed.changed) events.push(event);
  }
  for (const modifier of tracked.temporaryModifiers) {
    const event: Extract<SessionEvent, { type: "remove-temporary-modifier" }> =
      {
        type: "remove-temporary-modifier",
        participantId: request.targetId,
        modifierId: modifier.id,
      };
    const removed = applySessionEvent(nextSession, event);
    nextSession = removed.state;
    if (removed.changed) events.push(event);
  }

  return {
    request,
    powerId: request.power.id,
    effectId: request.rule.effectId,
    effect,
    encounter: consumed.encounter,
    action: consumed.action,
    session: nextSession,
    events,
    removedConditions: tracked.conditions,
    removedWeakenedTraits: tracked.weakenedTraits,
    removedTemporaryModifiers: tracked.temporaryModifiers,
  };
}
