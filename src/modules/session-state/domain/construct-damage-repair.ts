import type { EquipmentRepairCheck } from "../../equipment-lifecycle";
import {
  DAMAGE_RESISTANCE_SOURCE,
  NATURAL_DAMAGE_CONDITION_IDS,
} from "./damage-recovery";
import type {
  ConditionDuration,
  ConditionInstance,
  ParticipantSessionState,
  SessionState,
  TemporaryModifier,
} from "./types";

const DAMAGE_RESISTANCE_CONDITION_IDS = new Set<string>([
  ...NATURAL_DAMAGE_CONDITION_IDS,
  "moribundo",
  "morto",
]);

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateTechnologyRepairCheck(check: EquipmentRepairCheck): void {
  if (typeof check !== "object" || check === null || Array.isArray(check)) {
    throw new Error("construct repair check must be an object");
  }
  const fields = Object.keys(check);
  if (
    fields.length !== 2 ||
    !fields.includes("skillId") ||
    !fields.includes("outcome")
  ) {
    throw new Error("construct repair check contains invalid fields");
  }
  if (check.skillId !== "TECNOLOGIA") {
    throw new Error("construct repair requires Technology");
  }
  if (check.outcome !== "success") {
    throw new Error("construct repair requires a successful Technology check");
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

function isDamageResistanceCondition(condition: ConditionInstance): boolean {
  return (
    condition.source === DAMAGE_RESISTANCE_SOURCE &&
    DAMAGE_RESISTANCE_CONDITION_IDS.has(condition.conditionId)
  );
}

function isDamageResistancePenalty(modifier: TemporaryModifier): boolean {
  return (
    modifier.source === DAMAGE_RESISTANCE_SOURCE &&
    modifier.value < 0 &&
    modifier.appliesTo?.includes("salvamento") === true
  );
}

export function repairConstruct(
  state: SessionState,
  participantId: string,
  check: EquipmentRepairCheck,
): { state: SessionState; changed: boolean } {
  assertNonEmpty(participantId, "participant id must not be empty");
  validateTechnologyRepairCheck(check);

  const participant = Object.prototype.hasOwnProperty.call(
    state.participants,
    participantId,
  )
    ? state.participants[participantId]
    : undefined;
  if (participant === undefined) {
    throw new Error("participant must exist");
  }
  if (participant.kind !== "character" || participant.noStamina !== true) {
    throw new Error("only a registered Construct can be repaired");
  }

  const damageConditions = participant.conditions.filter(
    isDamageResistanceCondition,
  );
  const damagePenalties = participant.temporaryModifiers.filter(
    isDamageResistancePenalty,
  );
  if (damageConditions.length === 0 && damagePenalties.length === 0) {
    throw new Error("construct não precisa de reparo");
  }

  const nextParticipant: ParticipantSessionState = {
    ...participant,
    conditions: participant.conditions
      .filter((condition) => !isDamageResistanceCondition(condition))
      .map(cloneCondition),
    temporaryModifiers: participant.temporaryModifiers
      .filter((modifier) => !isDamageResistancePenalty(modifier))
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
    changed: true,
  };
}
