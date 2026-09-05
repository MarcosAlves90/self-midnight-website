import type { SessionState } from "./types";
import {
  isIncapacitatingCondition,
  isSurprisedCondition,
} from "./condition-implications";
import { isAsleepCondition } from "./sleep-condition";

export type SessionActionRestriction = "none" | "dazed" | "stunned";

const STUNNED_CONDITION_IDS = ["atordoado", "stunned"] as const;
const DAZED_CONDITION_IDS = ["tonto", "dazed", "abatido", "staggered"] as const;

export function getSessionActionRestriction(
  session: SessionState,
  participantId: string,
): SessionActionRestriction {
  const participant = session.participants[participantId];
  if (
    participant?.conditions.some(
      (condition) =>
        STUNNED_CONDITION_IDS.includes(
          condition.conditionId as (typeof STUNNED_CONDITION_IDS)[number],
        ) ||
        isSurprisedCondition(condition.conditionId) ||
        isAsleepCondition(condition.conditionId) ||
        isIncapacitatingCondition(condition.conditionId),
    )
  ) {
    return "stunned";
  }
  if (
    participant?.conditions.some((condition) =>
      DAZED_CONDITION_IDS.includes(
        condition.conditionId as (typeof DAZED_CONDITION_IDS)[number],
      ),
    )
  ) {
    return "dazed";
  }
  return "none";
}
