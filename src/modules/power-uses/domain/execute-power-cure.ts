import { hasEnvironmentalAirRestriction } from "@/modules/session-state/domain/air-restriction";
import type {
  CheckModifier,
  CheckTarget,
  D20Roller,
  ResolutionResult,
} from "../../check-resolution";
import { rollCheck } from "../../check-resolution";
import {
  consumeEncounterCureAction,
  consumeEncounterCureRetryAction,
  assertEncounterCureAvailable,
} from "../../combat-actions";
import {
  resolveAttack,
  type AttackRequest,
  type AttackResolution,
} from "../../combat-resolution";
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
import {
  getAfflictionThirdDegreeRecoveryContext,
  removeAfflictionRecoveryConditions,
} from "./execute-power-saving-affliction";
import {
  assertPowerTargetCanBeUsedOnObject,
  hasPowerModifier,
} from "./power-object-target";

const CURE_EFFECT_ID = "cura";
const CURE_DIFFICULTY = {
  label: "CD de Cura",
  value: 10,
  kind: "cd" as const,
};
const RESURRECTION_DIFFICULTY = {
  label: "CD de Ressurreição",
  value: 20,
  kind: "cd" as const,
};
const DAMAGE_RESISTANCE_SOURCE = "damage-resistance";
const RESURRECTION_MODIFIER_ID = "ressurreicao";
const PERSISTENT_MODIFIER_ID = "persistente";
const STABILIZE_MODIFIER_ID = "estabilizar";
const DAMAGE_CONDITION_ORDER = [
  "moribundo",
  "incapacitado",
  "abatido",
  "tonto",
] as const;
const ENERGIZING_MODIFIER_ID = "energizante";
const ENERGIZING_SOURCE = "cure:energizante";
const AREA_MODIFIER_ID = "area";
const PERCEPTION_MODIFIER_ID = "percepcao-extra";
const EMPATHETIC_MODIFIER_ID = "empatico";
const EMPATHETIC_SOURCE = "cure:empatico";
const DISEASE_POISON_SOURCE = "cure:disease-poison";
const FATIGUE_CONDITION_ORDER = ["exausto", "fatigado"] as const;
const FATIGUE_CONDITION_COST: Record<
  (typeof FATIGUE_CONDITION_ORDER)[number],
  number
> = {
  exausto: 2,
  fatigado: 1,
};
const CURE_ACTION_TYPES: readonly EncounterActionType[] = [
  "standard",
  "move",
  "free",
];

type DamageConditionId = (typeof DAMAGE_CONDITION_ORDER)[number];
type FatigueConditionId = (typeof FATIGUE_CONDITION_ORDER)[number];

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
  minutesSinceDeath?: number;
}

export interface PowerCureResurrectionResult {
  status: "restored" | "failed";
  minutesSinceDeath: number;
  retryRequiresExtraEffort: boolean;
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
  resurrection: PowerCureResurrectionResult | null;
}

export interface PowerCureAfflictionRecoveryRequest {
  power: Power;
  actorId: string;
  targetId: string;
  rule: PowerCureRule;
  modifiers: readonly CheckModifier[];
  afflictionPower: Power;
  afflictionEffectId: string;
}

export interface PowerCureAfflictionRecoveryResult {
  request: PowerCureAfflictionRecoveryRequest;
  powerId: string;
  effectId: string;
  effect: PowerEffectProfile;
  resolution: ResolutionResult;
  encounter: EncounterState;
  action: EncounterEvent;
  session: SessionState;
  events: readonly SessionEvent[];
  status: "ended" | "maintained";
}

export interface PowerCureAfflictionRecoveryTimedRetryRequest {
  failedUse: PowerCureAfflictionRecoveryResult;
  use: PowerCureAfflictionRecoveryRequest;
  minutesElapsed: number;
}

export interface PowerCureAfflictionRecoveryTimedRetryResult {
  request: PowerCureAfflictionRecoveryTimedRetryRequest;
  use: PowerCureAfflictionRecoveryResult;
  encounter: EncounterState;
  session: SessionState;
}

export interface PowerCureDiseasePoisonUseRequest {
  power: Power;
  actorId: string;
  targetId: string;
  rule: PowerCureRule;
}

export interface PowerCureDiseasePoisonUseResult {
  request: PowerCureDiseasePoisonUseRequest;
  powerId: string;
  effectId: string;
  effect: PowerEffectProfile;
  encounter: EncounterState;
  action: EncounterEvent;
  session: SessionState;
  events: readonly SessionEvent[];
  bonus: number;
}

export interface PowerCureDiseasePoisonAreaUseRequest {
  power: Power;
  actorId: string;
  targetIds: readonly string[];
  rule: PowerCureRule;
}

export interface PowerCureDiseasePoisonAreaUseResult {
  request: PowerCureDiseasePoisonAreaUseRequest;
  powerId: string;
  effectId: string;
  effect: PowerEffectProfile;
  encounter: EncounterState;
  action: EncounterEvent;
  session: SessionState;
  events: readonly SessionEvent[];
  bonus: number;
  bonusByTarget: Readonly<Record<string, number>>;
}

export interface PowerCureRetryRequest {
  participantId: string;
  turnKey: string;
  failedUse: PowerCureUseResult;
  use: PowerCureUseRequest;
}

export interface PowerCureRetryResult {
  request: PowerCureRetryRequest;
  authorization: Extract<SessionEvent, { type: "use-extra-effort" }>;
  use: PowerCureUseResult;
  encounter: EncounterState;
  session: SessionState;
}

export interface PowerCureTimedRetryRequest {
  failedUse: PowerCureUseResult;
  use: PowerCureUseRequest;
  minutesElapsed: number;
}

export interface PowerCureTimedRetryResult {
  request: PowerCureTimedRetryRequest;
  use: PowerCureUseResult;
  encounter: EncounterState;
  session: SessionState;
}

export interface PowerCureAreaUseRequest {
  power: Power;
  actorId: string;
  targetIds: readonly string[];
  rule: PowerCureRule;
  modifiers: readonly CheckModifier[];
}

export interface PowerCureAreaUseResult {
  request: PowerCureAreaUseRequest;
  powerId: string;
  effectId: string;
  effect: PowerEffectProfile;
  resolution: ResolutionResult;
  encounter: EncounterState;
  action: EncounterEvent;
  session: SessionState;
  events: readonly SessionEvent[];
  healed: number;
  healedByTarget: Readonly<Record<string, number>>;
}

export type PowerCureTouchRequest =
  | {
      kind: "attack";
      targetDefense: CheckTarget & { kind: "defesa" };
      modifiers: readonly CheckModifier[];
    }
  | {
      kind: "automatic";
      reason: "cooperative-immobile";
    };

export interface PowerCureAtDistanceUseRequest {
  power: Power;
  actorId: string;
  targetId: string;
  rule: PowerCureRule;
  modifiers: readonly CheckModifier[];
  touch: PowerCureTouchRequest;
}

export type PowerCureTouchResult =
  | { kind: "attack"; resolution: AttackResolution }
  | { kind: "automatic"; reason: "cooperative-immobile" };

export interface PowerCureAtDistanceUseResult {
  request: PowerCureAtDistanceUseRequest;
  powerId: string;
  effectId: string;
  effect: PowerEffectProfile;
  touch: PowerCureTouchResult;
  cure: PowerCureUseResult | null;
  encounter: EncounterState;
  action: EncounterEvent;
  session: SessionState;
}

export interface PowerCureAtPerceptionUseRequest extends PowerCureUseRequest {
  perception: { kind: "perception"; targetPerceived: true };
}

export type PowerCureAtPerceptionUseResult = Omit<
  PowerCureUseResult,
  "request"
> & {
  request: PowerCureAtPerceptionUseRequest;
  perception: { kind: "perception"; targetPerceived: true };
};

type CureActionConsumer = (
  encounter: EncounterState,
  participantId: string,
  actionType: EncounterActionType,
) => { encounter: EncounterState; action: EncounterEvent };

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
  if (
    request.minutesSinceDeath !== undefined &&
    (!Number.isFinite(request.minutesSinceDeath) ||
      request.minutesSinceDeath < 0)
  ) {
    throw new Error("resurrection minutes since death must be non-negative");
  }
}

function validateAfflictionRecoveryRequest(
  request: PowerCureAfflictionRecoveryRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power cure affliction recovery request must be an object");
  }
  assertOwnProperties(
    request,
    [
      "power",
      "actorId",
      "targetId",
      "rule",
      "modifiers",
      "afflictionPower",
      "afflictionEffectId",
    ],
    "power cure affliction recovery request fields must be own properties",
  );
  validateRequest({
    power: request.power,
    actorId: request.actorId,
    targetId: request.targetId,
    rule: request.rule,
    modifiers: request.modifiers,
  });
  assertNonEmpty(
    request.afflictionEffectId,
    "affliction recovery effect id must not be empty",
  );
}

function validateDiseasePoisonRequest(
  request: PowerCureDiseasePoisonUseRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power cure disease poison request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "targetId", "rule"],
    "power cure disease poison request fields must be own properties",
  );
  validateRequest({ ...request, modifiers: [] });
}

function validateDiseasePoisonAreaRequest(
  request: PowerCureDiseasePoisonAreaUseRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power cure disease poison area request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "targetIds", "rule"],
    "power cure disease poison area request fields must be own properties",
  );
  assertNonEmpty(
    request.actorId,
    "power cure disease poison area actor id must not be empty",
  );
  if (!Array.isArray(request.targetIds) || request.targetIds.length === 0) {
    throw new Error(
      "power cure disease poison area target ids must not be empty",
    );
  }
  const targets = new Set<string>();
  for (const targetId of request.targetIds) {
    assertNonEmpty(
      targetId,
      "power cure disease poison area target id must not be empty",
    );
    if (targets.has(targetId)) {
      throw new Error(
        "power cure disease poison area target ids must be unique",
      );
    }
    targets.add(targetId);
  }
  validateRequest({
    power: request.power,
    actorId: request.actorId,
    targetId: request.targetIds[0],
    rule: request.rule,
    modifiers: [],
  });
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
  allowIncurable = false,
): readonly ConditionInstance[] {
  const conditions = session.participants[participantId]?.conditions ?? [];
  const lacksAir = hasEnvironmentalAirRestriction(session, participantId);
  return [...conditions]
    .filter((condition) => !lacksAir ||
      (condition.conditionId !== "moribundo" &&
        (condition.conditionId !== "incapacitado" || condition.source !== "environmental-hazard")))
    .filter((condition) =>
      DAMAGE_CONDITION_ORDER.includes(
        condition.conditionId as DamageConditionId,
      ),
    )
    .filter((condition) => allowIncurable || condition.incurable !== true)
    .filter((condition) => condition.conditionId !== "morto")
    .sort(
      (left, right) =>
        DAMAGE_CONDITION_ORDER.indexOf(left.conditionId as DamageConditionId) -
        DAMAGE_CONDITION_ORDER.indexOf(right.conditionId as DamageConditionId),
    );
}

function hasEnergizingExtra(power: Power, effectId: string): boolean {
  return hasPowerModifier(power, effectId, ENERGIZING_MODIFIER_ID);
}

function createDiseasePoisonProtection(
  session: SessionState,
  targetId: string,
  bonus: number,
): TemporaryModifier {
  return {
    id: getNextSessionInstanceId(session, targetId, DISEASE_POISON_SOURCE),
    participantId: targetId,
    label: "Cura contra doença e veneno",
    value: bonus,
    appliesTo: ["salvamento"],
    appliesToDescriptors: ["doença", "veneno"],
    consumption: "next-applicable-check",
    source: DISEASE_POISON_SOURCE,
  };
}

function getFatigueConditions(
  session: SessionState,
  participantId: string,
): readonly ConditionInstance[] {
  const conditions = session.participants[participantId]?.conditions ?? [];
  return [...conditions]
    .filter((condition) =>
      FATIGUE_CONDITION_ORDER.includes(
        condition.conditionId as FatigueConditionId,
      ),
    )
    .sort(
      (left, right) =>
        FATIGUE_CONDITION_ORDER.indexOf(
          left.conditionId as FatigueConditionId,
        ) -
        FATIGUE_CONDITION_ORDER.indexOf(
          right.conditionId as FatigueConditionId,
        ),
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
  allowIncurable = false,
): readonly TemporaryModifier[] {
  return (session.participants[participantId]?.temporaryModifiers ?? []).filter(
    (modifier) =>
      isDamageResistancePenalty(modifier) &&
      (allowIncurable || modifier.incurable !== true),
  );
}

function hasRecoverableDamage(
  session: SessionState,
  participantId: string,
  includeFatigue: boolean,
  allowIncurable = false,
): boolean {
  return (
    getDamageConditions(session, participantId, allowIncurable).length > 0 ||
    getDamageResistancePenalties(session, participantId, allowIncurable)
      .length > 0 ||
    (includeFatigue && getFatigueConditions(session, participantId).length > 0)
  );
}

export function canRecoverFromOrdinaryCure(session: SessionState, participantId: string): boolean {
  return session.participants[participantId]?.kind === "character" &&
    !session.participants[participantId]?.absentAbilities?.includes("VIG") &&
    getMortoCondition(session, participantId) === undefined &&
    hasRecoverableDamage(session, participantId, false);
}

function getNextSessionInstanceId(
  state: SessionState,
  participantId: string,
  source = ENERGIZING_SOURCE,
): string {
  const ids = new Set<string>();
  for (const participant of Object.values(state.participants)) {
    for (const condition of participant.conditions) ids.add(condition.id);
    for (const modifier of participant.temporaryModifiers ?? []) {
      ids.add(modifier.id);
    }
  }

  let index = 1;
  let id = `${source}:${participantId}:${index}`;
  while (ids.has(id)) {
    index += 1;
    id = `${source}:${participantId}:${index}`;
  }
  return id;
}

function getMortoCondition(
  session: SessionState,
  participantId: string,
): ConditionInstance | undefined {
  return session.participants[participantId]?.conditions.find(
    (condition) => condition.conditionId === "morto",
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

function restoreMortoCondition(
  session: SessionState,
  condition: ConditionInstance,
): { state: SessionState; events: readonly SessionEvent[] } {
  const removeEvent = removeConditionEvent(condition);
  const removed = applySessionEvent(session, removeEvent);
  const restoredCondition = { ...condition };
  delete restoredCondition.failureDegrees;
  restoredCondition.conditionId = "incapacitado";
  restoredCondition.label = "Incapacitado";
  restoredCondition.duration = { kind: "until-recovery" };
  const applyEvent: Extract<SessionEvent, { type: "apply-condition" }> = {
    type: "apply-condition",
    condition: restoredCondition,
  };
  const applied = applySessionEvent(removed.state, applyEvent);
  return {
    state: applied.state,
    events: [removeEvent, applyEvent],
  };
}

interface CureRecoveryResult {
  state: SessionState;
  events: readonly SessionEvent[];
  healed: number;
  recoveredConditions: readonly ConditionInstance[];
}

function recoverCureTarget(
  state: SessionState,
  actorId: string,
  targetId: string,
  degree: number,
  includeFatigue: boolean,
  sourceState: SessionState = state,
  allowIncurable = false,
): CureRecoveryResult {
  let remaining = degree;
  let nextSession = state;
  const events: SessionEvent[] = [];
  const recoveredConditions: ConditionInstance[] = [];
  let healed = 0;
  const damageConditions = getDamageConditions(
    sourceState,
    targetId,
    allowIncurable,
  );
  for (const condition of damageConditions) {
    if (remaining <= 0) break;
    const event = removeConditionEvent(condition);
    const applied = applySessionEvent(nextSession, event);
    if (!applied.changed) continue;
    nextSession = applied.state;
    events.push(event);
    recoveredConditions.push(condition);
    healed += 1;
    remaining -= 1;
  }

  if (remaining > 0) {
    const penalties = getDamageResistancePenalties(
      sourceState,
      targetId,
      allowIncurable,
    );
    for (const modifier of penalties) {
      if (remaining <= 0) break;
      const event = removeModifierEvent(modifier);
      const applied = applySessionEvent(nextSession, event);
      if (!applied.changed) continue;
      nextSession = applied.state;
      events.push(event);
      healed += 1;
      remaining -= 1;
    }
  }

  const recoveredFatigue: ConditionInstance[] = [];
  if (includeFatigue) {
    for (const condition of getFatigueConditions(sourceState, targetId)) {
      const cost =
        FATIGUE_CONDITION_COST[condition.conditionId as FatigueConditionId];
      if (remaining < cost) continue;

      const event = removeConditionEvent(condition);
      const applied = applySessionEvent(nextSession, event);
      if (!applied.changed) continue;
      nextSession = applied.state;
      events.push(event);
      recoveredFatigue.push(condition);
      healed += 1;
      remaining -= cost;
    }

    for (const condition of recoveredFatigue) {
      const backlash: ConditionInstance = {
        ...condition,
        id: getNextSessionInstanceId(nextSession, actorId),
        participantId: actorId,
        source: ENERGIZING_SOURCE,
      };
      const event: Extract<SessionEvent, { type: "apply-condition" }> = {
        type: "apply-condition",
        condition: backlash,
      };
      const applied = applySessionEvent(nextSession, event);
      nextSession = applied.state;
      if (applied.changed) events.push(event);
    }
  }

  return { state: nextSession, events, healed, recoveredConditions };
}

function applyEmpathicBacklash(
  state: SessionState,
  actorId: string,
  conditions: readonly ConditionInstance[],
): { state: SessionState; events: readonly SessionEvent[] } {
  let nextSession = state;
  const events: SessionEvent[] = [];
  for (const condition of conditions) {
    const backlash: ConditionInstance = {
      ...condition,
      id: getNextSessionInstanceId(nextSession, actorId, EMPATHETIC_SOURCE),
      participantId: actorId,
      source: EMPATHETIC_SOURCE,
    };
    const event: Extract<SessionEvent, { type: "apply-condition" }> = {
      type: "apply-condition",
      condition: backlash,
    };
    const applied = applySessionEvent(nextSession, event);
    nextSession = applied.state;
    if (applied.changed) events.push(event);
  }
  return { state: nextSession, events };
}

function executeResurrection(
  encounter: EncounterState,
  session: SessionState,
  request: PowerCureUseRequest,
  effect: PowerEffectProfile,
  deadCondition: ConditionInstance,
  minutesSinceDeath: number,
  rollD20: D20Roller | undefined,
  consumeAction: CureActionConsumer,
): PowerCureUseResult {
  const resolution = rollCheck(
    {
      kind: "pericia",
      modifiers: [{ label: "Cura", value: effect.rank }, ...request.modifiers],
      target: RESURRECTION_DIFFICULTY,
    },
    rollD20,
  );
  const consumed = consumeAction(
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
      resurrection: {
        status: "failed",
        minutesSinceDeath,
        retryRequiresExtraEffort: true,
      },
    };
  }

  const restored = restoreMortoCondition(session, deadCondition);
  return {
    request,
    powerId: request.power.id,
    effectId: effect.effectId,
    effect,
    resolution,
    encounter: consumed.encounter,
    action: consumed.action,
    session: restored.state,
    events: restored.events,
    healed: 1,
    resurrection: {
      status: "restored",
      minutesSinceDeath,
      retryRequiresExtraEffort: false,
    },
  };
}

function executePowerCureInternal(
  encounter: EncounterState,
  session: SessionState,
  request: PowerCureUseRequest,
  rollD20?: D20Roller,
  consumeAction: CureActionConsumer = consumeEncounterCureAction,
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
  assertPowerTargetCanBeUsedOnObject(
    session,
    request.power,
    request.rule.effectId,
    request.targetId,
    "power cure requires afeta-objetos for object target",
    "power cure affects only objects",
  );
  const resurrection = hasPowerModifier(
    request.power,
    request.rule.effectId,
    RESURRECTION_MODIFIER_ID,
  );
  const empathetic = hasPowerModifier(
    request.power,
    request.rule.effectId,
    EMPATHETIC_MODIFIER_ID,
  );
  const persistent = hasPowerModifier(
    request.power,
    request.rule.effectId,
    PERSISTENT_MODIFIER_ID,
  );
  if (resurrection && empathetic) {
    throw new Error("power cure empathetic combination is unsupported");
  }
  if (
    hasPowerModifier(request.power, request.rule.effectId, AREA_MODIFIER_ID)
  ) {
    if (empathetic) {
      throw new Error("power cure empathetic combination is unsupported");
    }
    throw new Error("power cure area requires area operation");
  }
  const deadCondition = getMortoCondition(session, request.targetId);
  if (deadCondition !== undefined) {
    if (!resurrection) {
      throw new Error("power cure requires ressurreicao to restore morto");
    }
    if (deadCondition.incurable === true && !persistent) {
      throw new Error("power cure requires persistente for incurable damage");
    }
    if (request.minutesSinceDeath === undefined) {
      throw new Error("resurrection minutes since death are required");
    }
    if (request.minutesSinceDeath >= effect.rank) {
      throw new Error("resurrection target is outside rank window");
    }
    return executeResurrection(
      encounter,
      session,
      request,
      effect,
      deadCondition,
      request.minutesSinceDeath,
      rollD20,
      consumeAction,
    );
  }
  if (request.minutesSinceDeath !== undefined) {
    throw new Error("resurrection requires a morto target");
  }
  const energizing = hasEnergizingExtra(request.power, request.rule.effectId);
  const includeFatigue = energizing && request.actorId !== request.targetId;
  if (
    !hasRecoverableDamage(session, request.targetId, includeFatigue, persistent)
  ) {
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
  const consumed = consumeAction(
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
      resurrection: null,
    };
  }

  const recovered = recoverCureTarget(
    session,
    request.actorId,
    request.targetId,
    resolution.degree,
    includeFatigue,
    session,
    persistent,
  );
  let nextSession = recovered.state;
  const events: SessionEvent[] = [...recovered.events];
  if (
    empathetic &&
    request.actorId !== request.targetId &&
    recovered.recoveredConditions.length > 0
  ) {
    const backlash = applyEmpathicBacklash(
      nextSession,
      request.actorId,
      recovered.recoveredConditions,
    );
    nextSession = backlash.state;
    events.push(...backlash.events);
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
    healed: recovered.healed,
    resurrection: null,
  };
}

export function executePowerCure(
  encounter: EncounterState,
  session: SessionState,
  request: PowerCureUseRequest,
  rollD20?: D20Roller,
): PowerCureUseResult {
  return executePowerCureInternal(
    encounter,
    session,
    request,
    rollD20,
    consumeEncounterCureAction,
  );
}

export function executePowerCureAfflictionRecovery(
  encounter: EncounterState,
  session: SessionState,
  request: PowerCureAfflictionRecoveryRequest,
  rollD20?: D20Roller,
): PowerCureAfflictionRecoveryResult {
  validateAfflictionRecoveryRequest(request);
  const effect = getPowerEffectProfile(request.power, request.rule.effectId);
  if (effect.effectId !== CURE_EFFECT_ID) {
    throw new Error("power cure affliction recovery must use cura effect");
  }
  if (!hasParticipant(session, request.actorId)) {
    throw new Error("power cure actor must be a session participant");
  }
  if (!hasParticipant(session, request.targetId)) {
    throw new Error("power cure target must be a session participant");
  }
  if (request.actorId === request.targetId) {
    throw new Error("power cure affliction recovery requires outside help");
  }

  const affliction = getAfflictionThirdDegreeRecoveryContext(
    session,
    request.afflictionPower,
    request.afflictionEffectId,
    request.targetId,
  );
  const resolution = rollCheck(
    {
      kind: "pericia",
      modifiers: [{ label: "Cura", value: effect.rank }, ...request.modifiers],
      target: {
        label: "CD de Recuperação de Aflição",
        value: affliction.effect.rank + 10,
        kind: "cd",
      },
    },
    rollD20,
  );
  const consumed = consumeEncounterCureAction(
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
      status: "maintained",
    };
  }

  const removed = removeAfflictionRecoveryConditions(
    session,
    request.targetId,
    affliction.conditions,
  );
  return {
    request,
    powerId: request.power.id,
    effectId: effect.effectId,
    effect,
    resolution,
    encounter: consumed.encounter,
    action: consumed.action,
    session: removed.session,
    events: removed.events,
    status: "ended",
  };
}

export function executePowerCureDiseasePoison(
  encounter: EncounterState,
  session: SessionState,
  request: PowerCureDiseasePoisonUseRequest,
): PowerCureDiseasePoisonUseResult {
  validateDiseasePoisonRequest(request);
  const effect = getPowerEffectProfile(request.power, request.rule.effectId);
  if (effect.effectId !== CURE_EFFECT_ID) {
    throw new Error("power cure disease poison must use cura effect");
  }
  if (
    hasPowerModifier(request.power, request.rule.effectId, AREA_MODIFIER_ID)
  ) {
    throw new Error("power cure disease poison area requires area operation");
  }
  if (!hasParticipant(session, request.actorId)) {
    throw new Error(
      "power cure disease poison actor must be a session participant",
    );
  }
  if (!hasParticipant(session, request.targetId)) {
    throw new Error(
      "power cure disease poison target must be a session participant",
    );
  }

  const modifier = createDiseasePoisonProtection(
    session,
    request.targetId,
    effect.rank,
  );
  const event: Extract<SessionEvent, { type: "apply-temporary-modifier" }> = {
    type: "apply-temporary-modifier",
    modifier,
  };
  const applied = applySessionEvent(session, event);
  const consumed = consumeEncounterCureAction(
    encounter,
    request.actorId,
    request.rule.actionType,
  );

  return {
    request,
    powerId: request.power.id,
    effectId: effect.effectId,
    effect,
    encounter: consumed.encounter,
    action: consumed.action,
    session: applied.state,
    events: [event],
    bonus: effect.rank,
  };
}

export function executePowerCureDiseasePoisonArea(
  encounter: EncounterState,
  session: SessionState,
  request: PowerCureDiseasePoisonAreaUseRequest,
): PowerCureDiseasePoisonAreaUseResult {
  validateDiseasePoisonAreaRequest(request);
  const effect = getPowerEffectProfile(request.power, request.rule.effectId);
  if (effect.effectId !== CURE_EFFECT_ID) {
    throw new Error("power cure disease poison area must use cura effect");
  }
  if (
    !hasPowerModifier(request.power, request.rule.effectId, AREA_MODIFIER_ID)
  ) {
    throw new Error("power cure disease poison area requires area modifier");
  }
  if (
    hasPowerModifier(
      request.power,
      request.rule.effectId,
      RESURRECTION_MODIFIER_ID,
    )
  ) {
    throw new Error(
      "power cure disease poison area does not support ressurreicao",
    );
  }
  if (
    hasPowerModifier(
      request.power,
      request.rule.effectId,
      STABILIZE_MODIFIER_ID,
    )
  ) {
    throw new Error(
      "power cure disease poison area does not support estabilizar",
    );
  }
  if (!hasParticipant(session, request.actorId)) {
    throw new Error(
      "power cure disease poison area actor must be a session participant",
    );
  }
  for (const targetId of request.targetIds) {
    if (!hasParticipant(session, targetId)) {
      throw new Error(
        "power cure disease poison area target must be a session participant",
      );
    }
  }

  const consumed = consumeEncounterCureAction(
    encounter,
    request.actorId,
    request.rule.actionType,
  );
  let nextSession = session;
  const events: SessionEvent[] = [];
  const bonusByTarget: Record<string, number> = {};
  for (const targetId of request.targetIds) {
    const event: Extract<SessionEvent, { type: "apply-temporary-modifier" }> = {
      type: "apply-temporary-modifier",
      modifier: createDiseasePoisonProtection(
        nextSession,
        targetId,
        effect.rank,
      ),
    };
    nextSession = applySessionEvent(nextSession, event).state;
    events.push(event);
    bonusByTarget[targetId] = effect.rank;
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
    bonus: effect.rank,
    bonusByTarget,
  };
}

function validatePowerCureAreaRequest(request: PowerCureAreaUseRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power cure area request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "targetIds", "rule", "modifiers"],
    "power cure area request fields must be own properties",
  );
  assertNonEmpty(request.actorId, "power cure area actor id must not be empty");
  if (!Array.isArray(request.targetIds) || request.targetIds.length === 0) {
    throw new Error("power cure area target ids must not be empty");
  }
  const targets = new Set<string>();
  for (const targetId of request.targetIds) {
    assertNonEmpty(targetId, "power cure area target id must not be empty");
    if (targets.has(targetId)) {
      throw new Error("power cure area target ids must be unique");
    }
    targets.add(targetId);
  }
  validateRequest({
    power: request.power,
    actorId: request.actorId,
    targetId: request.targetIds[0],
    rule: request.rule,
    modifiers: request.modifiers,
  });
}

export function executePowerCureArea(
  encounter: EncounterState,
  session: SessionState,
  request: PowerCureAreaUseRequest,
  rollD20?: D20Roller,
): PowerCureAreaUseResult {
  validatePowerCureAreaRequest(request);
  const effect = getPowerEffectProfile(request.power, request.rule.effectId);
  if (effect.effectId !== CURE_EFFECT_ID) {
    throw new Error("power cure area must use cura effect");
  }
  if (
    !hasPowerModifier(request.power, request.rule.effectId, AREA_MODIFIER_ID)
  ) {
    throw new Error("power cure area requires area modifier");
  }
  if (
    hasPowerModifier(
      request.power,
      request.rule.effectId,
      RESURRECTION_MODIFIER_ID,
    )
  ) {
    throw new Error("power cure area does not support ressurreicao");
  }
  if (
    hasPowerModifier(
      request.power,
      request.rule.effectId,
      STABILIZE_MODIFIER_ID,
    )
  ) {
    throw new Error("power cure area does not support estabilizar");
  }
  if (!hasParticipant(session, request.actorId)) {
    throw new Error("power cure area actor must be a session participant");
  }
  for (const targetId of request.targetIds) {
    if (!hasParticipant(session, targetId)) {
      throw new Error("power cure area target must be a session participant");
    }
    assertPowerTargetCanBeUsedOnObject(
      session,
      request.power,
      request.rule.effectId,
      targetId,
      "power cure area requires afeta-objetos for object target",
      "power cure area affects only objects",
    );
    if (getMortoCondition(session, targetId) !== undefined) {
      throw new Error("power cure area does not support morto targets");
    }
  }

  const energizing = hasEnergizingExtra(request.power, request.rule.effectId);
  const persistent = hasPowerModifier(
    request.power,
    request.rule.effectId,
    PERSISTENT_MODIFIER_ID,
  );
  const hasRecoverableTarget = request.targetIds.some((targetId) =>
    hasRecoverableDamage(
      session,
      targetId,
      energizing && request.actorId !== targetId,
      persistent,
    ),
  );
  if (!hasRecoverableTarget) {
    throw new Error("power cure area targets have no recoverable damage");
  }

  const resolution = rollCheck(
    {
      kind: "pericia",
      modifiers: [{ label: "Cura", value: effect.rank }, ...request.modifiers],
      target: CURE_DIFFICULTY,
    },
    rollD20,
  );
  const consumed = consumeEncounterCureAction(
    encounter,
    request.actorId,
    request.rule.actionType,
  );
  const healedByTarget: Record<string, number> = {};
  for (const targetId of request.targetIds) healedByTarget[targetId] = 0;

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
      healedByTarget,
    };
  }

  let nextSession = session;
  const events: SessionEvent[] = [];
  const empathetic = hasPowerModifier(
    request.power,
    request.rule.effectId,
    EMPATHETIC_MODIFIER_ID,
  );
  const empatheticConditions: ConditionInstance[] = [];
  let healed = 0;
  for (const targetId of request.targetIds) {
    const recovered = recoverCureTarget(
      nextSession,
      request.actorId,
      targetId,
      resolution.degree,
      energizing && request.actorId !== targetId,
      session,
      persistent,
    );
    nextSession = recovered.state;
    healedByTarget[targetId] = recovered.healed;
    healed += recovered.healed;
    events.push(...recovered.events);
    if (empathetic && targetId !== request.actorId) {
      empatheticConditions.push(...recovered.recoveredConditions);
    }
  }
  if (empatheticConditions.length > 0) {
    const backlash = applyEmpathicBacklash(
      nextSession,
      request.actorId,
      empatheticConditions,
    );
    nextSession = backlash.state;
    events.push(...backlash.events);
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
    healed,
    healedByTarget,
  };
}

function validatePowerCureAtDistanceRequest(
  request: PowerCureAtDistanceUseRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power cure at distance request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "targetId", "rule", "modifiers", "touch"],
    "power cure at distance request fields must be own properties",
  );
  validateRequest({
    power: request.power,
    actorId: request.actorId,
    targetId: request.targetId,
    rule: request.rule,
    modifiers: request.modifiers,
  });
  if (typeof request.touch !== "object" || request.touch === null) {
    throw new Error("power cure touch request must be an object");
  }
  if (request.touch.kind === "automatic") {
    if (request.touch.reason !== "cooperative-immobile") {
      throw new Error("power cure touch automatic reason is invalid");
    }
    return;
  }
  if (request.touch.kind !== "attack") {
    throw new Error("power cure touch request kind is invalid");
  }
  assertOwnProperties(
    request.touch,
    ["kind", "targetDefense", "modifiers"],
    "power cure touch attack fields must be own properties",
  );
  if (!Array.isArray(request.touch.modifiers)) {
    throw new Error("power cure touch modifiers must be a list");
  }
}

export function executePowerCureAtDistance(
  encounter: EncounterState,
  session: SessionState,
  request: PowerCureAtDistanceUseRequest,
  rollD20?: D20Roller,
): PowerCureAtDistanceUseResult {
  validatePowerCureAtDistanceRequest(request);
  const effect = getPowerEffectProfile(request.power, request.rule.effectId);
  if (effect.effectId !== CURE_EFFECT_ID) {
    throw new Error("power cure at distance must use cura effect");
  }
  if (effect.range !== "distancia") {
    throw new Error("power cure at distance requires distance range");
  }
  if (
    hasPowerModifier(request.power, request.rule.effectId, AREA_MODIFIER_ID) ||
    hasPowerModifier(
      request.power,
      request.rule.effectId,
      RESURRECTION_MODIFIER_ID,
    ) ||
    hasPowerModifier(
      request.power,
      request.rule.effectId,
      STABILIZE_MODIFIER_ID,
    )
  ) {
    throw new Error("power cure at distance combination is unsupported");
  }
  if (!hasParticipant(session, request.actorId)) {
    throw new Error(
      "power cure at distance actor must be a session participant",
    );
  }
  if (!hasParticipant(session, request.targetId)) {
    throw new Error(
      "power cure at distance target must be a session participant",
    );
  }
  assertPowerTargetCanBeUsedOnObject(
    session,
    request.power,
    request.rule.effectId,
    request.targetId,
    "power cure at distance requires afeta-objetos for object target",
    "power cure at distance affects only objects",
  );
  if (getMortoCondition(session, request.targetId) !== undefined) {
    throw new Error("power cure at distance does not support morto targets");
  }
  const energizing = hasEnergizingExtra(request.power, request.rule.effectId);
  const persistent = hasPowerModifier(
    request.power,
    request.rule.effectId,
    PERSISTENT_MODIFIER_ID,
  );
  if (
    !hasRecoverableDamage(
      session,
      request.targetId,
      energizing && request.actorId !== request.targetId,
      persistent,
    )
  ) {
    throw new Error("power cure at distance target has no recoverable damage");
  }
  assertEncounterCureAvailable(encounter, request.actorId);

  const touch: PowerCureTouchResult =
    request.touch.kind === "automatic"
      ? { kind: "automatic", reason: request.touch.reason }
      : (() => {
          const attack: AttackRequest = {
            attackerId: request.actorId,
            targetId: request.targetId,
            effectId: request.rule.effectId,
            modifiers: request.touch.modifiers,
            targetDefense: request.touch.targetDefense,
          };
          return {
            kind: "attack" as const,
            resolution: resolveAttack(attack, rollD20),
          };
        })();

  if (touch.kind === "attack" && touch.resolution.outcome === "miss") {
    const consumed = consumeEncounterCureAction(
      encounter,
      request.actorId,
      request.rule.actionType,
    );
    return {
      request,
      powerId: request.power.id,
      effectId: effect.effectId,
      effect,
      touch,
      cure: null,
      encounter: consumed.encounter,
      action: consumed.action,
      session,
    };
  }

  const cure = executePowerCureInternal(
    encounter,
    session,
    {
      power: request.power,
      actorId: request.actorId,
      targetId: request.targetId,
      rule: request.rule,
      modifiers: request.modifiers,
    },
    rollD20,
    consumeEncounterCureAction,
  );
  return {
    request,
    powerId: request.power.id,
    effectId: effect.effectId,
    effect,
    touch,
    cure,
    encounter: cure.encounter,
    action: cure.action,
    session: cure.session,
  };
}

function validatePowerCureAtPerceptionRequest(
  request: PowerCureAtPerceptionUseRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power cure at perception request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "targetId", "rule", "modifiers", "perception"],
    "power cure at perception request fields must be own properties",
  );
  validateRequest(request);
  if (typeof request.perception !== "object" || request.perception === null) {
    throw new Error("power cure perception evidence must be an object");
  }
  if (
    request.perception.kind !== "perception" ||
    request.perception.targetPerceived !== true
  ) {
    throw new Error("power cure perception target must be perceived");
  }
}

export function executePowerCureAtPerception(
  encounter: EncounterState,
  session: SessionState,
  request: PowerCureAtPerceptionUseRequest,
  rollD20?: D20Roller,
): PowerCureAtPerceptionUseResult {
  validatePowerCureAtPerceptionRequest(request);
  const effect = getPowerEffectProfile(request.power, request.rule.effectId);
  if (effect.effectId !== CURE_EFFECT_ID) {
    throw new Error("power cure at perception must use cura effect");
  }
  if (effect.range !== "distancia") {
    throw new Error("power cure at perception requires distance range");
  }
  if (
    !hasPowerModifier(
      request.power,
      request.rule.effectId,
      PERCEPTION_MODIFIER_ID,
    )
  ) {
    throw new Error("power cure at perception requires perception modifier");
  }
  if (
    hasPowerModifier(request.power, request.rule.effectId, AREA_MODIFIER_ID) ||
    hasPowerModifier(
      request.power,
      request.rule.effectId,
      RESURRECTION_MODIFIER_ID,
    ) ||
    hasPowerModifier(
      request.power,
      request.rule.effectId,
      STABILIZE_MODIFIER_ID,
    )
  ) {
    throw new Error("power cure at perception combination is unsupported");
  }
  if (request.minutesSinceDeath !== undefined) {
    throw new Error("power cure at perception does not support resurrection");
  }
  assertEncounterCureAvailable(encounter, request.actorId);

  const use = executePowerCureInternal(
    encounter,
    session,
    request,
    rollD20,
    consumeEncounterCureAction,
  );
  return {
    ...use,
    request,
    perception: request.perception,
  };
}

function assertValidRetryRequest(request: PowerCureRetryRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power cure retry request must be an object");
  }
  assertOwnProperties(
    request,
    ["participantId", "turnKey", "failedUse", "use"],
    "power cure retry request fields must be own properties",
  );
  assertNonEmpty(
    request.participantId,
    "power cure retry participant id must not be empty",
  );
  assertNonEmpty(
    request.turnKey,
    "power cure retry turn key must not be empty",
  );
  if (typeof request.failedUse !== "object" || request.failedUse === null) {
    throw new Error("power cure retry failed use must be an object");
  }
  if (request.failedUse.resolution.outcome !== "failure") {
    throw new Error("power cure retry requires a failed Cure");
  }
  validateRequest(request.use);
  if (
    request.failedUse.request.actorId !== request.participantId ||
    request.use.actorId !== request.participantId ||
    request.failedUse.request.targetId !== request.use.targetId ||
    request.failedUse.request.power.id !== request.use.power.id ||
    request.failedUse.request.rule.effectId !== request.use.rule.effectId ||
    request.failedUse.request.minutesSinceDeath !==
      request.use.minutesSinceDeath
  ) {
    throw new Error("power cure retry requires a failed Cure");
  }
}

function assertValidTimedRetryRequest(
  request: PowerCureTimedRetryRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power cure timed retry request must be an object");
  }
  assertOwnProperties(
    request,
    ["failedUse", "use", "minutesElapsed"],
    "power cure timed retry request fields must be own properties",
  );
  if (!Number.isFinite(request.minutesElapsed) || request.minutesElapsed < 1) {
    throw new Error("power cure timed retry requires at least one minute");
  }
  if (typeof request.failedUse !== "object" || request.failedUse === null) {
    throw new Error("power cure timed retry failed use must be an object");
  }
  if (request.failedUse.resolution.outcome !== "failure") {
    throw new Error("power cure timed retry requires a failed Cure");
  }
  validateRequest(request.use);
  if (
    request.failedUse.request.actorId !== request.use.actorId ||
    request.failedUse.request.targetId !== request.use.targetId ||
    request.failedUse.request.power.id !== request.use.power.id ||
    request.failedUse.request.rule.effectId !== request.use.rule.effectId ||
    request.failedUse.request.minutesSinceDeath !==
      request.use.minutesSinceDeath
  ) {
    throw new Error("power cure timed retry requires a failed Cure");
  }
}

function assertValidAfflictionTimedRetryRequest(
  request: PowerCureAfflictionRecoveryTimedRetryRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error(
      "power cure affliction timed retry request must be an object",
    );
  }
  assertOwnProperties(
    request,
    ["failedUse", "use", "minutesElapsed"],
    "power cure affliction timed retry request fields must be own properties",
  );
  if (!Number.isFinite(request.minutesElapsed) || request.minutesElapsed < 1) {
    throw new Error(
      "power cure affliction timed retry requires at least one minute",
    );
  }
  if (typeof request.failedUse !== "object" || request.failedUse === null) {
    throw new Error(
      "power cure affliction timed retry failed use must be an object",
    );
  }
  if (request.failedUse.resolution.outcome !== "failure") {
    throw new Error(
      "power cure affliction timed retry requires a failed Healing",
    );
  }
  validateAfflictionRecoveryRequest(request.use);
  if (
    request.failedUse.request.actorId !== request.use.actorId ||
    request.failedUse.request.targetId !== request.use.targetId ||
    request.failedUse.request.power.id !== request.use.power.id ||
    request.failedUse.request.rule.effectId !== request.use.rule.effectId ||
    request.failedUse.request.afflictionPower.id !==
      request.use.afflictionPower.id ||
    request.failedUse.request.afflictionEffectId !==
      request.use.afflictionEffectId
  ) {
    throw new Error(
      "power cure affliction timed retry requires a failed Healing",
    );
  }
}

export function executePowerCureRetry(
  encounter: EncounterState,
  session: SessionState,
  request: PowerCureRetryRequest,
  rollD20?: D20Roller,
): PowerCureRetryResult {
  assertValidRetryRequest(request);
  const currentTurnKey = `${encounter.round}:${encounter.activeParticipantId}`;
  if (request.turnKey !== currentTurnKey) {
    throw new Error("power cure retry turn key does not match encounter turn");
  }
  if (
    request.failedUse.encounter.id !== encounter.id ||
    request.failedUse.encounter.round !== encounter.round ||
    request.failedUse.encounter.activeParticipantId !==
      encounter.activeParticipantId ||
    request.failedUse.encounter.cureUseTurnByParticipant?.[
      request.participantId
    ] !== request.turnKey
  ) {
    throw new Error("power cure retry requires a failed Cure");
  }

  const authorization: Extract<SessionEvent, { type: "use-extra-effort" }> = {
    type: "use-extra-effort",
    participantId: request.participantId,
    turnKey: request.turnKey,
    benefit: "cure-retry",
  };
  const authorized = applySessionEvent(session, authorization);
  const use = executePowerCureInternal(
    encounter,
    authorized.state,
    request.use,
    rollD20,
    consumeEncounterCureRetryAction,
  );

  return {
    request,
    authorization,
    use,
    encounter: use.encounter,
    session: use.session,
  };
}

export function executePowerCureRetryAfterMinute(
  encounter: EncounterState,
  session: SessionState,
  request: PowerCureTimedRetryRequest,
  rollD20?: D20Roller,
): PowerCureTimedRetryResult {
  assertValidTimedRetryRequest(request);
  if (request.failedUse.encounter.id !== encounter.id) {
    throw new Error("power cure timed retry requires a failed Cure");
  }

  const failedTurnKey = `${request.failedUse.encounter.round}:${request.failedUse.encounter.activeParticipantId}`;
  const currentTurnKey = `${encounter.round}:${encounter.activeParticipantId}`;
  if (failedTurnKey === currentTurnKey) {
    throw new Error("power cure timed retry requires a later encounter turn");
  }
  assertEncounterCureAvailable(encounter, request.use.actorId);

  const use = executePowerCureInternal(
    encounter,
    session,
    request.use,
    rollD20,
    consumeEncounterCureAction,
  );
  return {
    request,
    use,
    encounter: use.encounter,
    session: use.session,
  };
}

export function executePowerCureAfflictionRecoveryRetryAfterMinute(
  encounter: EncounterState,
  session: SessionState,
  request: PowerCureAfflictionRecoveryTimedRetryRequest,
  rollD20?: D20Roller,
): PowerCureAfflictionRecoveryTimedRetryResult {
  assertValidAfflictionTimedRetryRequest(request);
  if (request.failedUse.encounter.id !== encounter.id) {
    throw new Error(
      "power cure affliction timed retry requires a failed Healing",
    );
  }

  const failedTurnKey = `${request.failedUse.encounter.round}:${request.failedUse.encounter.activeParticipantId}`;
  const currentTurnKey = `${encounter.round}:${encounter.activeParticipantId}`;
  if (failedTurnKey === currentTurnKey) {
    throw new Error(
      "power cure affliction timed retry requires a later encounter turn",
    );
  }
  assertEncounterCureAvailable(encounter, request.use.actorId);

  const use = executePowerCureAfflictionRecovery(
    encounter,
    session,
    request.use,
    rollD20,
  );
  return {
    request,
    use,
    encounter: use.encounter,
    session: use.session,
  };
}
