import type { SessionState } from "./types";
import {
  isIncapacitatingCondition,
  isUnawareCondition,
} from "./condition-implications";
import { isAsleepCondition } from "./sleep-condition";

export type SessionAwareness = "aware" | "unaware";

export function getSessionAwareness(
  session: SessionState,
  participantId: string,
): SessionAwareness {
  const participant = session.participants[participantId];
  return participant?.conditions.some(
    (condition) =>
      isAsleepCondition(condition.conditionId) ||
      isIncapacitatingCondition(condition.conditionId) ||
      isUnawareCondition(condition.conditionId),
  )
    ? "unaware"
    : "aware";
}
