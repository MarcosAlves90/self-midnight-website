import type { SessionState } from "./types";

export type SessionActionRestriction = "none" | "dazed";

export function getSessionActionRestriction(
  session: SessionState,
  participantId: string,
): SessionActionRestriction {
  const participant = session.participants[participantId];
  if (
    participant?.conditions.some(
      (condition) => condition.conditionId === "tonto",
    )
  ) {
    return "dazed";
  }
  return "none";
}
