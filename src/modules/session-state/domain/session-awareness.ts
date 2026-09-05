import type { SessionState } from "./types";
import { isAsleepCondition } from "./sleep-condition";

export type SessionAwareness = "aware" | "unaware";

export function getSessionAwareness(
  session: SessionState,
  participantId: string,
): SessionAwareness {
  const participant = session.participants[participantId];
  return participant?.conditions.some((condition) =>
    isAsleepCondition(condition.conditionId),
  )
    ? "unaware"
    : "aware";
}
