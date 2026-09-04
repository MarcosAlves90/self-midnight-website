import type { SessionState } from "./types";

export type SessionActionRestriction = "none" | "dazed" | "stunned";

const STUNNED_CONDITION_IDS = ["atordoado", "stunned"] as const;

export function getSessionActionRestriction(
  session: SessionState,
  participantId: string,
): SessionActionRestriction {
  const participant = session.participants[participantId];
  if (
    participant?.conditions.some((condition) =>
      STUNNED_CONDITION_IDS.includes(
        condition.conditionId as (typeof STUNNED_CONDITION_IDS)[number],
      ),
    )
  ) {
    return "stunned";
  }
  if (
    participant?.conditions.some(
      (condition) => condition.conditionId === "tonto",
    )
  ) {
    return "dazed";
  }
  return "none";
}
