import { isSessionDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { appendConstructDamageMilestone } from "./construct-damage-history";
import type {
  ConditionInstance,
  ParticipantSessionState,
  RegenerationState,
  SessionState,
  TemporaryModifier,
} from "./types";
import {
  DAMAGE_RESISTANCE_SOURCE,
  NATURAL_DAMAGE_CONDITION_IDS,
} from "./damage-recovery";

const TICKS_PER_MINUTE = 10;

export type RegenerationAdvancePhase =
  | "penalty"
  | "condition"
  | "none"
  | "ineligible"
  | "source-unavailable";

export interface RegenerationAdvanceResult {
  state: SessionState;
  participantId: string;
  phase: RegenerationAdvancePhase;
  removedPenaltyIds: readonly string[];
  removedConditionIds: readonly string[];
  changed: boolean;
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function cloneCondition(condition: ConditionInstance): ConditionInstance {
  return {
    ...condition,
    components: [...condition.components],
    ...(condition.duration === undefined
      ? {}
      : { duration: { ...condition.duration } }),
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
      : { duration: { ...modifier.duration } }),
  };
}

function cloneRegeneration(regeneration: RegenerationState): RegenerationState {
  return { ...regeneration };
}

function getParticipant(
  state: SessionState,
  participantId: string,
): ParticipantSessionState | undefined {
  return Object.prototype.hasOwnProperty.call(state.participants, participantId)
    ? state.participants[participantId]
    : undefined;
}

function getEligiblePenalties(
  participant: ParticipantSessionState,
  regeneration: RegenerationState,
): readonly TemporaryModifier[] {
  return (participant.temporaryModifiers ?? []).filter(
    (modifier) =>
      modifier.source === DAMAGE_RESISTANCE_SOURCE &&
      modifier.value === -1 &&
      modifier.appliesTo?.includes("salvamento") &&
      (regeneration.persistent === true || modifier.incurable !== true),
  );
}

function getEligibleConditions(
  participant: ParticipantSessionState,
  regeneration: RegenerationState,
): readonly ConditionInstance[] {
  return NATURAL_DAMAGE_CONDITION_IDS.flatMap((conditionId) =>
    participant.conditions.filter(
      (condition) =>
        condition.source === DAMAGE_RESISTANCE_SOURCE &&
        condition.conditionId === conditionId &&
        (regeneration.persistent === true || condition.incurable !== true),
    ),
  );
}

function isIneligible(participant: ParticipantSessionState): boolean {
  return (
    participant.kind === "object" ||
    participant.conditions.some(
      (condition) =>
        condition.conditionId === "moribundo" ||
        condition.conditionId === "morto",
    )
  );
}

function withRegeneration(
  state: SessionState,
  participantId: string,
  participant: ParticipantSessionState,
  regeneration: RegenerationState,
  conditions: readonly ConditionInstance[],
  temporaryModifiers: readonly TemporaryModifier[],
): SessionState {
  return {
    ...state,
    participants: {
      ...state.participants,
      [participantId]: {
        ...participant,
        conditions: conditions.map(cloneCondition),
        temporaryModifiers: temporaryModifiers.map(cloneTemporaryModifier),
        regeneration: cloneRegeneration(regeneration),
      },
    },
  };
}

function createNoopResult(
  state: SessionState,
  participantId: string,
  phase: RegenerationAdvancePhase,
): RegenerationAdvanceResult {
  return {
    state,
    participantId,
    phase,
    removedPenaltyIds: [],
    removedConditionIds: [],
    changed: false,
  };
}

export function advanceRegeneration(
  state: SessionState,
  participantId: string,
): RegenerationAdvanceResult {
  assertNonEmpty(participantId, "participant id must not be empty");
  const participant = getParticipant(state, participantId);
  if (participant === undefined || participant.regeneration === undefined) {
    return createNoopResult(state, participantId, "none");
  }
  if (isIneligible(participant)) {
    return createNoopResult(state, participantId, "ineligible");
  }

  const regeneration = participant.regeneration;
  if (
    !isSessionDevicePowerAvailable(state, participantId, regeneration.powerId) ||
    (regeneration.source !== undefined && regeneration.sourceAvailable !== true)
  ) {
    return createNoopResult(state, participantId, "source-unavailable");
  }
  const penalties = getEligiblePenalties(participant, regeneration);
  if (penalties.length > 0) {
    const availableUnits = regeneration.penaltyProgress + regeneration.rank;
    const recoverableCount = Math.min(
      Math.floor(availableUnits / TICKS_PER_MINUTE),
      penalties.length,
    );
    const removedPenaltyIds = penalties
      .slice(0, recoverableCount)
      .map((penalty) => penalty.id);
    const removedIds = new Set(removedPenaltyIds);
    const penaltyProgress =
      recoverableCount === penalties.length
        ? 0
        : availableUnits % TICKS_PER_MINUTE;
    const nextRegeneration: RegenerationState = {
      ...regeneration,
      penaltyProgress,
      conditionProgress: 0,
    };
    const nextState = withRegeneration(
      state,
      participantId,
      participant,
      nextRegeneration,
      participant.conditions,
      (participant.temporaryModifiers ?? []).filter(
        (modifier) => !removedIds.has(modifier.id),
      ),
    );
    return {
      state: removedPenaltyIds.length
        ? appendConstructDamageMilestone(
            nextState,
            participantId,
            "regeneration",
          )
        : nextState,
      participantId,
      phase: "penalty",
      removedPenaltyIds,
      removedConditionIds: [],
      changed:
        recoverableCount > 0 ||
        penaltyProgress !== regeneration.penaltyProgress,
    };
  }

  const conditions = getEligibleConditions(participant, regeneration);
  if (conditions.length === 0) {
    if (
      regeneration.penaltyProgress === 0 &&
      regeneration.conditionProgress === 0
    ) {
      return createNoopResult(state, participantId, "none");
    }
    const resetState = withRegeneration(
      state,
      participantId,
      participant,
      { ...regeneration, penaltyProgress: 0, conditionProgress: 0 },
      participant.conditions,
      participant.temporaryModifiers ?? [],
    );
    return {
      state: resetState,
      participantId,
      phase: "none",
      removedPenaltyIds: [],
      removedConditionIds: [],
      changed: true,
    };
  }

  const availableUnits = regeneration.conditionProgress + regeneration.rank;
  const recoverableCount = Math.min(
    Math.floor(availableUnits / TICKS_PER_MINUTE),
    conditions.length,
  );
  const removedConditionIds = conditions
    .slice(0, recoverableCount)
    .map((condition) => condition.id);
  const removedIds = new Set(removedConditionIds);
  const conditionProgress =
    recoverableCount === conditions.length
      ? 0
      : availableUnits % TICKS_PER_MINUTE;
  const nextRegeneration: RegenerationState = {
    ...regeneration,
    penaltyProgress: 0,
    conditionProgress,
  };
  const nextState = withRegeneration(
    state,
    participantId,
    participant,
    nextRegeneration,
    participant.conditions.filter((condition) => !removedIds.has(condition.id)),
    participant.temporaryModifiers ?? [],
  );
  return {
    state: removedConditionIds.length
      ? appendConstructDamageMilestone(nextState, participantId, "regeneration")
      : nextState,
    participantId,
    phase: "condition",
    removedPenaltyIds: [],
    removedConditionIds,
    changed:
      recoverableCount > 0 ||
      conditionProgress !== regeneration.conditionProgress,
  };
}
