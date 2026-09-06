import type { SessionState } from "./types";
import {
  isHinderedCondition,
  isImmobileCondition,
} from "./condition-implications";
import { hasSessionDebilitatedAbility } from "./session-debilitated-ability";

const IMMOBILE_DEBILITATED_ABILITY_IDS = ["FOR", "AGI", "DES"] as const;

export type SessionMovementRestriction = "normal" | "hindered" | "immobile";

export function getSessionMovementRestriction(
  session: SessionState,
  participantId: string,
): SessionMovementRestriction {
  const conditions = session.participants[participantId]?.conditions;

  if (
    conditions?.some((condition) =>
      isImmobileCondition(condition.conditionId),
    ) ||
    IMMOBILE_DEBILITATED_ABILITY_IDS.some((abilityId) =>
      hasSessionDebilitatedAbility(session, participantId, abilityId),
    )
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
