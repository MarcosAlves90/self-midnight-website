import type { SessionAttackRange } from "./session-attack-modifiers";
import { hasSessionDebilitatedAbility } from "./session-debilitated-ability";
import { hasSessionAbsentAbility } from "./session-absent-ability";
import type { SessionState } from "./types";

export type SessionAttackRestriction =
  | "none"
  | "close-forbidden"
  | "physical-forbidden";

export function getSessionAttackRestriction(
  session: SessionState,
  participantId: string,
  range: SessionAttackRange,
): SessionAttackRestriction {
  if (
    (range === "close" || range === "ranged") &&
    hasSessionAbsentAbility(session, participantId, "DES")
  ) {
    return "physical-forbidden";
  }

  if (
    range === "close" &&
    (hasSessionDebilitatedAbility(session, participantId, "LUT") ||
      hasSessionAbsentAbility(session, participantId, "LUT"))
  ) {
    return "close-forbidden";
  }

  return "none";
}

export function assertSessionAttackAllowed(
  session: SessionState,
  participantId: string,
  range: SessionAttackRange,
): void {
  const restriction = getSessionAttackRestriction(
    session,
    participantId,
    range,
  );

  if (restriction === "physical-forbidden") {
    throw new Error("absent Dexterity cannot make physical attacks");
  }

  if (restriction === "close-forbidden") {
    throw new Error(
      hasSessionAbsentAbility(session, participantId, "LUT")
        ? "absent Fighting cannot make close attacks"
        : "debilitated Fighting cannot make close attacks",
    );
  }
}
