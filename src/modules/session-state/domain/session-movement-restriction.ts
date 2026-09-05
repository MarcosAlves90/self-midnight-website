import type { SessionState } from "./types";
import {
  isHinderedCondition,
  isImmobileCondition,
} from "./condition-implications";

export type SessionMovementRestriction = "normal" | "hindered" | "immobile";

export function getSessionMovementRestriction(
  session: SessionState,
  participantId: string,
): SessionMovementRestriction {
  const conditions = session.participants[participantId]?.conditions;

  if (
    conditions?.some((condition) => isImmobileCondition(condition.conditionId))
  ) {
    return "immobile";
  }
  if (
    conditions?.some((condition) => isHinderedCondition(condition.conditionId))
  ) {
    return "hindered";
  }
  return "normal";
}
