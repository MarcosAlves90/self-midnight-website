import type { SavingThrowResolution } from "../../combat-resolution";
import {
  applySessionEvent,
  DAMAGE_RESISTANCE_SOURCE,
  wakeAfterEffectResistance,
  type ConditionInstance,
  type SessionEvent,
  type SessionState,
} from "../../session-state";

export { DAMAGE_RESISTANCE_SOURCE } from "../../session-state";
const DAMAGE_RESISTANCE_PENALTY_LABEL = "Dano: penalidade de Resistência";

type DamageConditionId =
  | "tonto"
  | "abatido"
  | "incapacitado"
  | "moribundo"
  | "morto";

interface DamageConditionDefinition {
  conditionId: DamageConditionId;
  label: string;
  duration: ConditionInstance["duration"];
}

export interface DamageResistanceConsequenceResult {
  resolution: SavingThrowResolution;
  degree: number;
  state: SessionState;
  events: readonly SessionEvent[];
  changed: boolean;
}

export interface DamageResistanceConsequenceOptions {
  incurable?: boolean;
  effectSource?: string;
  /** Handbook p. 245: only the consequence is upgraded, not the original roll. */
  targetIsMinion?: boolean;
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

function validateResolution(resolution: SavingThrowResolution, expectedSave: "resistencia" | "fortitude"): void {
  if (typeof resolution !== "object" || resolution === null) {
    throw new Error("damage resistance resolution must be an object");
  }
  assertOwnProperties(
    resolution,
    ["request", "outcome", "check"],
    "damage resistance resolution fields must be own properties",
  );
  if (resolution.request === null || typeof resolution.request !== "object") {
    throw new Error("damage resistance request must be an object");
  }
  assertOwnProperties(
    resolution.request,
    ["targetId", "save"],
    "damage resistance request fields must be own properties",
  );
  assertNonEmpty(
    resolution.request.targetId,
    "damage resistance target id must not be empty",
  );
  if (resolution.request.save !== expectedSave) {
    throw new Error(`damage resistance resolution must use ${expectedSave}`);
  }
  if (resolution.outcome !== "resisted" && resolution.outcome !== "failed") {
    throw new Error("damage resistance outcome is invalid");
  }
  if (resolution.check === null || typeof resolution.check !== "object") {
    throw new Error("damage resistance check must be an object");
  }
  assertOwnProperties(
    resolution.check,
    ["degree"],
    "damage resistance check fields must be own properties",
  );
  if (!Number.isInteger(resolution.check.degree)) {
    throw new Error("damage resistance degree must be an integer");
  }
  if (
    (resolution.outcome === "failed" && resolution.check.degree >= 0) ||
    (resolution.outcome === "resisted" && resolution.check.degree < 0)
  ) {
    throw new Error("damage resistance outcome and degree do not match");
  }
}

function getNextId(
  state: SessionState,
  prefix: string,
  participantId: string,
): string {
  const ids = new Set<string>();
  for (const participant of Object.values(state.participants)) {
    for (const condition of participant.conditions) ids.add(condition.id);
    for (const modifier of participant.temporaryModifiers ?? []) {
      ids.add(modifier.id);
    }
  }

  let index = 1;
  let id = `${prefix}:${participantId}:${index}`;
  while (ids.has(id)) {
    index += 1;
    id = `${prefix}:${participantId}:${index}`;
  }
  return id;
}

function getCurrentDamageCondition(
  state: SessionState,
  participantId: string,
): ConditionInstance | undefined {
  return state.participants[participantId]?.conditions.find(
    (condition) =>
      condition.source === DAMAGE_RESISTANCE_SOURCE &&
      ["tonto", "abatido", "incapacitado", "moribundo", "morto"].includes(
        condition.conditionId,
      ),
  );
}

function getConditionDefinition(
  conditionId: DamageConditionId,
  activeParticipantId: string | null,
  targetId: string,
): DamageConditionDefinition {
  switch (conditionId) {
    case "tonto":
      return {
        conditionId,
        label: "Tonto",
        duration: {
          kind: "turns",
          remaining: activeParticipantId === targetId ? 2 : 1,
        },
      };
    case "abatido":
      return {
        conditionId,
        label: "Abatido",
        duration: { kind: "until-recovery" },
      };
    case "incapacitado":
      return {
        conditionId,
        label: "Incapacitado",
        duration: { kind: "until-recovery" },
      };
    case "moribundo":
      return {
        conditionId,
        label: "Moribundo",
        duration: { kind: "until-recovery" },
      };
    case "morto":
      return { conditionId, label: "Morto", duration: { kind: "permanent" } };
  }
}

function getNextConditionId(
  degree: number,
  current: DamageConditionId | undefined,
): DamageConditionId | null {
  if (current === "morto") return null;
  if (current === "moribundo") return "morto";
  if (current === "incapacitado") return "moribundo";
  if (current === "abatido") {
    return degree >= 3 ? "incapacitado" : null;
  }
  if (degree >= 4) return "incapacitado";
  if (degree === 3) return "abatido";
  if (degree === 2) return current === "tonto" ? null : "tonto";
  return null;
}

function applyDamagePenalty(
  state: SessionState,
  participantId: string,
  incurable: boolean,
  effectSource: string | undefined,
): { state: SessionState; event: SessionEvent } {
  const event: Extract<SessionEvent, { type: "apply-temporary-modifier" }> = {
    type: "apply-temporary-modifier",
    modifier: {
      id: getNextId(state, "damage-resistance:penalty", participantId),
      participantId,
      label: DAMAGE_RESISTANCE_PENALTY_LABEL,
      value: -1,
      appliesTo: ["salvamento"],
      source: DAMAGE_RESISTANCE_SOURCE,
      ...(effectSource === undefined ? {} : { effectSource }),
      ...(incurable ? { incurable: true } : {}),
      duration: { kind: "until-recovery" },
    },
  };
  return { ...applySessionEvent(state, event), event };
}

function applyDamageCondition(
  state: SessionState,
  targetId: string,
  conditionId: DamageConditionId,
  activeParticipantId: string | null,
  current: ConditionInstance | undefined,
  incurable: boolean,
  effectSource: string | undefined,
): { state: SessionState; events: SessionEvent[] } {
  let nextState = state;
  const events: SessionEvent[] = [];
  if (current !== undefined) {
    const removeEvent: Extract<SessionEvent, { type: "remove-condition" }> = {
      type: "remove-condition",
      participantId: targetId,
      conditionInstanceId: current.id,
    };
    const removed = applySessionEvent(nextState, removeEvent);
    nextState = removed.state;
    if (removed.changed) events.push(removeEvent);
  }

  const definition = getConditionDefinition(
    conditionId,
    activeParticipantId,
    targetId,
  );
  const applyEvent: Extract<SessionEvent, { type: "apply-condition" }> = {
    type: "apply-condition",
    condition: {
      id: getNextId(nextState, "damage-resistance:condition", targetId),
      participantId: targetId,
      conditionId: definition.conditionId,
      label: definition.label,
      components: ["condition"],
      source: DAMAGE_RESISTANCE_SOURCE,
      ...(effectSource === undefined ? {} : { effectSource }),
      ...(incurable || current?.incurable === true ? { incurable: true } : {}),
      duration: definition.duration,
    },
  };
  const applied = applySessionEvent(nextState, applyEvent);
  nextState = applied.state;
  if (applied.changed) events.push(applyEvent);
  return { state: nextState, events };
}

export function applyDamageResistanceConsequences(
  state: SessionState,
  resolution: SavingThrowResolution,
  activeParticipantId: string | null,
  options: DamageResistanceConsequenceOptions = {},
): DamageResistanceConsequenceResult {
  return applyDamageConsequencesWithSave(state, resolution, activeParticipantId, options, "resistencia");
}

export function applyEnvironmentalPoisonDamageConsequences(
  state: SessionState,
  resolution: SavingThrowResolution,
  activeParticipantId: string | null,
  sourceId: string,
  targetIsMinion = false,
): DamageResistanceConsequenceResult {
  return applyDamageConsequencesWithSave(state, resolution, activeParticipantId,
    { effectSource: `environmental-hazard:${sourceId}:poison-damage`, targetIsMinion }, "fortitude");
}

function applyDamageConsequencesWithSave(
  state: SessionState,
  resolution: SavingThrowResolution,
  activeParticipantId: string | null,
  options: DamageResistanceConsequenceOptions,
  expectedSave: "resistencia" | "fortitude",
): DamageResistanceConsequenceResult {
  validateResolution(resolution, expectedSave);
  if (options.effectSource !== undefined) {
    assertNonEmpty(
      options.effectSource,
      "damage resistance effect source must be a non-empty string",
    );
  }
  assertNonEmpty(
    activeParticipantId ?? resolution.request.targetId,
    "active participant id must not be empty",
  );

  const targetId = resolution.request.targetId;
  const wake = wakeAfterEffectResistance(state, targetId);
  if (resolution.outcome === "resisted") {
    return {
      resolution, degree: 0, state: wake.session, events: wake.events,
      changed: wake.session !== state,
    };
  }

  const degree = options.targetIsMinion ? 4 : Math.min(4, Math.abs(resolution.check.degree));
  const current = getCurrentDamageCondition(wake.session, targetId);
  const allConditions = wake.session.participants[targetId]?.conditions ?? [];
  const currentSeverity = allConditions.some(
    ({ conditionId }) => conditionId === "morto" || conditionId === "dead",
  ) ? "morto" : allConditions.some(
    ({ conditionId }) => conditionId === "moribundo" || conditionId === "dying",
  ) ? "moribundo" : allConditions.some(
    ({ conditionId }) => conditionId === "incapacitado" || conditionId === "incapacitated",
  ) ? "incapacitado" : current?.conditionId as DamageConditionId | undefined;
  const nextConditionId = getNextConditionId(degree, currentSeverity);
  const penalty = applyDamagePenalty(
    wake.session,
    targetId,
    options.incurable === true,
    options.effectSource,
  );
  let nextState = penalty.state;
  const events: SessionEvent[] = [...wake.events, penalty.event];

  if (nextConditionId !== null) {
    const condition = applyDamageCondition(
      nextState,
      targetId,
      nextConditionId,
      activeParticipantId,
      current,
      options.incurable === true,
      options.effectSource,
    );
    nextState = condition.state;
    events.push(...condition.events);
  }

  return {
    resolution,
    degree,
    state: nextState,
    events,
    changed: nextState !== state,
  };
}
