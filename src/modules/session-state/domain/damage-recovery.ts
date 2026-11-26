import type {
  ConditionDuration,
  ConditionInstance,
  ParticipantSessionState,
  SessionState,
  TemporaryModifier,
} from "./types";

export const DAMAGE_RESISTANCE_SOURCE = "damage-resistance" as const;

export const NATURAL_DAMAGE_CONDITION_IDS = [
  "incapacitado",
  "abatido",
  "tonto",
] as const;

export type NaturalDamageConditionId =
  (typeof NATURAL_DAMAGE_CONDITION_IDS)[number];

export type NaturalDamageRecoveryStep =
  | {
      kind: "condition";
      conditionId: NaturalDamageConditionId;
      conditionInstanceId: string;
      label: string;
    }
  | {
      kind: "penalty";
      modifierId: string;
      label: string;
    }
  | { kind: "none" }
  | {
      kind: "ineligible";
      reason: "object" | "construct" | "moribundo" | "morto";
    };

export interface NaturalDamageRecoveryResult {
  state: SessionState;
  step: NaturalDamageRecoveryStep;
  changed: boolean;
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function cloneDuration(
  duration: ConditionDuration | undefined,
): ConditionDuration | undefined {
  return duration === undefined ? undefined : { ...duration };
}

function cloneCondition(condition: ConditionInstance): ConditionInstance {
  return {
    ...condition,
    components: [...condition.components],
    ...(condition.duration === undefined
      ? {}
      : { duration: cloneDuration(condition.duration) }),
  };
}

function cloneTemporaryModifier(
  modifier: TemporaryModifier,
): TemporaryModifier {
  return {
    ...modifier,
    ...(modifier.appliesTo === undefined
      ? {}
      : { appliesTo: [...modifier.appliesTo] }),
    ...(modifier.appliesToDescriptors === undefined
      ? {}
      : { appliesToDescriptors: [...modifier.appliesToDescriptors] }),
    ...(modifier.duration === undefined
      ? {}
      : { duration: cloneDuration(modifier.duration) }),
  };
}

function getParticipant(
  state: SessionState,
  participantId: string,
): ParticipantSessionState | undefined {
  return Object.prototype.hasOwnProperty.call(state.participants, participantId)
    ? state.participants[participantId]
    : undefined;
}

function getWorstDamageCondition(
  participant: ParticipantSessionState,
): ConditionInstance | undefined {
  for (const conditionId of NATURAL_DAMAGE_CONDITION_IDS) {
    const condition = participant.conditions.find(
      (candidate) =>
        candidate.source === DAMAGE_RESISTANCE_SOURCE &&
        candidate.conditionId === conditionId,
    );
    if (condition !== undefined) return condition;
  }
  return undefined;
}

function getDamageResistancePenalty(
  participant: ParticipantSessionState,
): TemporaryModifier | undefined {
  return (participant.temporaryModifiers ?? []).find(
    (modifier) =>
      modifier.source === DAMAGE_RESISTANCE_SOURCE &&
      modifier.value === -1 &&
      modifier.appliesTo?.includes("salvamento"),
  );
}

export function getNaturalDamageRecoveryStep(
  state: SessionState,
  participantId: string,
): NaturalDamageRecoveryStep {
  assertNonEmpty(participantId, "participant id must not be empty");
  const participant = getParticipant(state, participantId);
  if (participant === undefined) return { kind: "none" };
  if (participant.kind === "object") {
    return { kind: "ineligible", reason: "object" };
  }
  if (participant.noStamina === true) {
    return { kind: "ineligible", reason: "construct" };
  }
  if (
    participant.conditions.some(
      (condition) => condition.conditionId === "morto",
    )
  ) {
    return { kind: "ineligible", reason: "morto" };
  }
  if (
    participant.conditions.some(
      (condition) => condition.conditionId === "moribundo",
    )
  ) {
    return { kind: "ineligible", reason: "moribundo" };
  }

  const condition = getWorstDamageCondition(participant);
  if (condition !== undefined) {
    return {
      kind: "condition",
      conditionId: condition.conditionId as NaturalDamageConditionId,
      conditionInstanceId: condition.id,
      label: condition.label,
    };
  }

  const penalty = getDamageResistancePenalty(participant);
  if (penalty !== undefined) {
    return {
      kind: "penalty",
      modifierId: penalty.id,
      label: penalty.label,
    };
  }

  return { kind: "none" };
}

export function recoverNaturalDamage(
  state: SessionState,
  participantId: string,
): NaturalDamageRecoveryResult {
  const step = getNaturalDamageRecoveryStep(state, participantId);
  if (step.kind !== "condition" && step.kind !== "penalty") {
    return { state, step, changed: false };
  }

  const participant = getParticipant(state, participantId);
  if (participant === undefined) {
    return { state, step: { kind: "none" }, changed: false };
  }

  const nextParticipant: ParticipantSessionState = {
    ...participant,
    conditions: participant.conditions
      .filter(
        (condition) =>
          step.kind !== "condition" ||
          condition.id !== step.conditionInstanceId,
      )
      .map(cloneCondition),
    temporaryModifiers: (participant.temporaryModifiers ?? [])
      .filter(
        (modifier) =>
          step.kind !== "penalty" || modifier.id !== step.modifierId,
      )
      .map(cloneTemporaryModifier),
  };

  return {
    state: {
      ...state,
      participants: {
        ...state.participants,
        [participantId]: nextParticipant,
      },
    },
    step,
    changed: true,
  };
}
