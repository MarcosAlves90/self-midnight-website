import type { SessionState } from "./types";
import {
  isIncapacitatingCondition,
  isTerminalCondition,
  isUnawareCondition,
} from "./condition-implications";
import { isAsleepCondition } from "./sleep-condition";
import { hasSessionDebilitatedAbility } from "./session-debilitated-ability";

const UNAWARE_DEBILITATED_ABILITY_IDS = ["VIG", "INT", "PRO", "PRE"] as const;

export type SessionAwareness = "aware" | "unaware";

export function getSessionAwareness(
  session: SessionState,
  participantId: string,
): SessionAwareness {
  const participant = session.participants[participantId];
  return participant?.conditions.some(
    (condition) =>
      isAsleepCondition(condition.conditionId) ||
      isIncapacitatingCondition(condition.conditionId) || isTerminalCondition(condition.conditionId) ||
      isUnawareCondition(condition.conditionId) ||
      condition.conditionId === "inconsciente" || condition.conditionId === "unconscious",
  ) ||
    UNAWARE_DEBILITATED_ABILITY_IDS.some((abilityId) =>
      hasSessionDebilitatedAbility(session, participantId, abilityId),
    )
    ? "unaware"
    : "aware";
}
