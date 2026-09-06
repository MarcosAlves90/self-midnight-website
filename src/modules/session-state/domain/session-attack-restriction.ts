import type { SessionAttackRange } from "./session-attack-modifiers";
import { hasSessionDebilitatedAbility } from "./session-debilitated-ability";
import type { SessionState } from "./types";

export type SessionAttackRestriction = "none" | "close-forbidden";

export function getSessionAttackRestriction(
  session: SessionState,
  participantId: string,
  range: SessionAttackRange,
): SessionAttackRestriction {
  return range === "close" &&
    hasSessionDebilitatedAbility(session, participantId, "LUT")
    ? "close-forbidden"
    : "none";
}

export function assertSessionAttackAllowed(
  session: SessionState,
  participantId: string,
  range: SessionAttackRange,
): void {
  if (
    getSessionAttackRestriction(session, participantId, range) ===
    "close-forbidden"
  ) {
    throw new Error("debilitated Fighting cannot make close attacks");
  }
}
