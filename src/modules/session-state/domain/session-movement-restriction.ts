import type { SessionState } from "./types";
import {
  isHinderedCondition,
  isImmobileCondition,
} from "./condition-implications";
import { hasSessionAbsentAbility } from "./session-absent-ability";
import { hasSessionDebilitatedAbility } from "./session-debilitated-ability";

const IMMOBILE_DEBILITATED_ABILITY_IDS = ["FOR", "AGI", "DES"] as const;
const IMMOBILE_ABSENT_ABILITY_IDS = ["FOR", "AGI"] as const;

/** One restored trait is insufficient for a construct to move on its own. */
export function hasImmobileConstructAnatomy(session: SessionState, participantId: string): boolean {
  const participant = Object.hasOwn(session.participants, participantId) ? session.participants[participantId] : undefined;
  return participant?.kind === "character" && participant.noStamina === true &&
    (participant.constructBasePair === "strength-agility" ||
      IMMOBILE_ABSENT_ABILITY_IDS.every((ability) => participant.absentAbilities?.includes(ability))) &&
    IMMOBILE_ABSENT_ABILITY_IDS.some((ability) => participant.absentAbilities?.includes(ability));
}

export type SessionMovementRestriction = "normal" | "hindered" | "immobile";

export function getSessionMovementRestriction(
  session: SessionState,
  participantId: string,
  { ignoreConstructAnatomy = false }: { ignoreConstructAnatomy?: boolean } = {},
): SessionMovementRestriction {
  const conditions = session.participants[participantId]?.conditions;
  const constructAnatomy = hasImmobileConstructAnatomy(session, participantId);
  const absentPhysicalPair = IMMOBILE_ABSENT_ABILITY_IDS.every((abilityId) =>
    hasSessionAbsentAbility(session, participantId, abilityId),
  );

  if (
    conditions?.some((condition) =>
      isImmobileCondition(condition.conditionId),
    ) ||
    (constructAnatomy ? !ignoreConstructAnatomy : absentPhysicalPair) ||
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
