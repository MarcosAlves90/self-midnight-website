import type { SessionState } from "./types";
import {
  isDazedCondition,
  isIncapacitatingCondition,
  isStunnedCondition,
  isSurprisedCondition,
} from "./condition-implications";
import { isAsleepCondition } from "./sleep-condition";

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
        isSurprisedCondition(condition.conditionId) ||
        isAsleepCondition(condition.conditionId) ||
        isIncapacitatingCondition(condition.conditionId),
    )
  ) {
    return "stunned";
  }
  if (
    participant?.conditions.some((condition) =>
      isDazedCondition(condition.conditionId),
    )
  ) {
    return "dazed";
  }
  return "none";
}
