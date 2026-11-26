import type { SessionState } from "./types";
import {
  isDazedCondition,
  isEntrancedCondition,
  isIncapacitatingCondition,
  isStunnedCondition,
  isSurprisedCondition,
} from "./condition-implications";
import { isAsleepCondition } from "./sleep-condition";
import { hasSessionDebilitatedAbility } from "./session-debilitated-ability";

const STUNNED_DEBILITATED_ABILITY_IDS = ["FOR", "VIG", "AGI", "DES"] as const;

export type SessionActionRestriction = "none" | "dazed" | "stunned";

export function getSessionActionRestriction(
  session: SessionState,
  participantId: string,
): SessionActionRestriction {
  const participant = session.participants[participantId];
  if (
    participant?.conditions.some(
      (condition) =>
        isStunnedCondition(condition.conditionId) ||
        isEntrancedCondition(condition.conditionId) ||
        isSurprisedCondition(condition.conditionId) ||
        isAsleepCondition(condition.conditionId) ||
        isIncapacitatingCondition(condition.conditionId),
    ) ||
    STUNNED_DEBILITATED_ABILITY_IDS.some((abilityId) =>
      hasSessionDebilitatedAbility(session, participantId, abilityId),
    )
  ) {
    return "stunned";
  }
  if (
    participant?.conditions.some((condition) =>
      isDazedCondition(condition.conditionId),
    ) ||
    hasSessionDebilitatedAbility(session, participantId, "LUT")
  ) {
    return "dazed";
  }
  return "none";
}
