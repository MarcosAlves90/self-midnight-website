import type { SessionState } from "./types";
import {
  isHinderedCondition,
  isImmobileCondition,
} from "./condition-implications";
import { hasSessionAbsentAbility } from "./session-absent-ability";
import { hasSessionDebilitatedAbility } from "./session-debilitated-ability";

const IMMOBILE_DEBILITATED_ABILITY_IDS = ["FOR", "AGI", "DES"] as const;
const IMMOBILE_ABSENT_ABILITY_IDS = ["FOR", "AGI"] as const;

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
    IMMOBILE_ABSENT_ABILITY_IDS.every((abilityId) =>
      hasSessionAbsentAbility(session, participantId, abilityId),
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
