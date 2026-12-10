import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import type {
  EncounterActionType,
  EncounterEvent,
  EncounterState,
} from "../../encounter-state";
import { consumeEncounterCureAction } from "../../combat-actions";
import {
  getPowerEffectProfile,
  matchesPowerDescriptors,
  type Power,
  type PowerEffectProfile,
} from "../../powers";
import {
  applySessionEvent,
  type SessionEvent,
  type SessionState,
  type WeakenedTrait,
} from "../../session-state";
import type { PowerCureRule } from "./execute-power-cure";
import { assertPowerTargetCanBeUsedOnObject } from "./power-object-target";

const CURE_EFFECT_ID = "cura";
const RESTORATIVE_MODIFIER_ID = "restaurativo";
const PERSISTENT_MODIFIER_ID = "persistente";
const CURE_ACTION_TYPES: readonly EncounterActionType[] = [
  "standard",
  "move",
  "free",
];

export interface PowerCureRestorativeUseRequest {
  power: Power;
  actorId: string;
  targetId: string;
  traitId: string;
  rule: PowerCureRule;
}

export interface PowerCureRestorativeUseResult {
  request: PowerCureRestorativeUseRequest;
  powerId: string;
  effectId: string;
  effect: PowerEffectProfile;
  encounter: EncounterState;
  action: EncounterEvent;
  session: SessionState;
  events: readonly SessionEvent[];
  status: "restored";
  restoredPoints: number;
  remainingPoints: number;
  weakenedTrait: WeakenedTrait | null;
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

function validateRequest(request: PowerCureRestorativeUseRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power cure restorative request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "targetId", "traitId", "rule"],
    "power cure restorative request fields must be own properties",
  );
  assertNonEmpty(
    request.actorId,
    "power cure restorative actor id must not be empty",
  );
  assertNonEmpty(
    request.targetId,
    "power cure restorative target id must not be empty",
  );
  assertNonEmpty(
    request.traitId,
    "power cure restorative trait id must not be empty",
  );
  if (typeof request.rule !== "object" || request.rule === null) {
    throw new Error("power cure restorative rule must be an object");
  }
  assertOwnProperties(
    request.rule,
    ["effectId", "actionType"],
    "power cure restorative rule fields must be own properties",
  );
  assertNonEmpty(request.rule.effectId, "power effect id must not be empty");
  if (!CURE_ACTION_TYPES.includes(request.rule.actionType)) {
    throw new Error("power cure restorative action type is invalid");
  }
}

function hasParticipant(session: SessionState, participantId: string): boolean {
  return Object.prototype.hasOwnProperty.call(
    session.participants,
    participantId,
  );
}

function matchesRestorativeDescriptors(
  healingDescriptors: readonly string[],
  weakenedDescriptors: readonly string[] | undefined,
): boolean {
  return matchesPowerDescriptors(healingDescriptors, weakenedDescriptors);
}

function hasPowerModifier(
  power: Power,
  effectId: string,
  modifierId: string,
): boolean {
  return power.modifiers.some((modifier) => {
    if (modifier.modifierId !== modifierId) return false;
    const appliesTo = modifier.appliesTo ?? modifier.modifier.appliesTo;
    return appliesTo === undefined || appliesTo.includes(effectId);
  });
}

export function executePowerCureRestorative(
  encounter: EncounterState,
  session: SessionState,
  request: PowerCureRestorativeUseRequest,
): PowerCureRestorativeUseResult {
  validateRequest(request);
  const effect = getPowerEffectProfile(request.power, request.rule.effectId);
  if (effect.effectId !== CURE_EFFECT_ID) {
    throw new Error("power cure restorative must use cura effect");
  }
  if (
    !hasPowerModifier(
      request.power,
      request.rule.effectId,
      RESTORATIVE_MODIFIER_ID,
    )
  ) {
    throw new Error("power cure restorative requires restaurativo modifier");
  }
  if (!hasParticipant(session, request.actorId)) {
    throw new Error(
      "power cure restorative actor must be a session participant",
    );
  }
  if (!hasParticipant(session, request.targetId)) {
    throw new Error(
      "power cure restorative target must be a session participant",
    );
  }
  assertPowerTargetCanBeUsedOnObject(
    session,
    request.power,
    request.rule.effectId,
    request.targetId,
    "power cure restorative requires afeta-objetos for object target",
    "power cure restorative affects only objects",
  );

  const weakenedTrait = session.participants[
    request.targetId
  ]?.weakenedTraits?.find((candidate) => candidate.traitId === request.traitId);
  if (weakenedTrait === undefined) {
    throw new Error("power cure restorative target has no weakened trait");
  }
  if (
    weakenedTrait.incurable === true &&
    !hasPowerModifier(
      request.power,
      request.rule.effectId,
      PERSISTENT_MODIFIER_ID,
    )
  ) {
    throw new Error(
      "power cure restorative requires persistente for incurable trait",
    );
  }
  if (
    !matchesRestorativeDescriptors(
      getEffectDescriptors(request.power, request.rule.effectId),
      weakenedTrait.descriptors,
    )
  ) {
    throw new Error("power cure restorative descriptors do not match");
  }

  const restoredPoints = Math.min(effect.rank, weakenedTrait.points);
  const remainingPoints = weakenedTrait.points - restoredPoints;
  const consumed = consumeEncounterCureAction(
    encounter,
    request.actorId,
    request.rule.actionType,
  );

  let nextSession = session;
  let event: SessionEvent;
  let nextWeakenedTrait: WeakenedTrait | null;
  if (remainingPoints === 0) {
    event = {
      type: "remove-weakened-trait",
      participantId: weakenedTrait.participantId,
      weakenedTraitId: weakenedTrait.id,
    };
    nextWeakenedTrait = null;
  } else {
    nextWeakenedTrait = {
      ...weakenedTrait,
      points: remainingPoints,
    };
    event = {
      type: "apply-weakened-trait",
      weakenedTrait: nextWeakenedTrait,
    };
  }
  nextSession = applySessionEvent(nextSession, event).state;

  return {
    request,
    powerId: request.power.id,
    effectId: effect.effectId,
    effect,
    encounter: consumed.encounter,
    action: consumed.action,
    session: nextSession,
    events: [event],
    status: "restored",
    restoredPoints,
    remainingPoints,
    weakenedTrait: nextWeakenedTrait,
    automatic: true,
  };
}
