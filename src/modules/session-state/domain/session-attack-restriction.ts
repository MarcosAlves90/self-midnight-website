import type { SessionAttackRange } from "./session-attack-modifiers";
import { hasSessionDebilitatedAbility } from "./session-debilitated-ability";
import { hasSessionAbsentAbility } from "./session-absent-ability";
import { hasImmobileConstructAnatomy } from "./session-movement-restriction";
import type { SessionState } from "./types";
import type { EncounterActionNature } from "../../encounter-state";

export type SessionAttackRestriction =
  | "none"
  | "close-forbidden"
  | "physical-forbidden";

const IMMOBILE_ABSENT_ABILITY_IDS = ["FOR", "AGI"] as const;

function hasAbsentStrengthAndAgility(
  session: SessionState,
  participantId: string,
): boolean {
  return IMMOBILE_ABSENT_ABILITY_IDS.every((abilityId) =>
    hasSessionAbsentAbility(session, participantId, abilityId),
  );
}

export function getSessionAttackRestriction(
  session: SessionState,
  participantId: string,
  range: SessionAttackRange,
  actionNature?: EncounterActionNature,
): SessionAttackRestriction {
  if (
    (range === "close" || range === "ranged") &&
    hasSessionAbsentAbility(session, participantId, "DES")
  ) {
    return "physical-forbidden";
  }

  if (
    actionNature === "physical" &&
    (hasAbsentStrengthAndAgility(session, participantId) || hasImmobileConstructAnatomy(session, participantId))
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
  actionNature?: EncounterActionNature,
): void {
  if (
    (range === "close" || range === "ranged") &&
    hasSessionAbsentAbility(session, participantId, "DES")
  ) {
    throw new Error("absent Dexterity cannot make physical attacks");
  }

  if (
    actionNature === "physical" &&
    hasAbsentStrengthAndAgility(session, participantId)
  ) {
    throw new Error("absent Strength and Agility cannot make physical attacks");
  }

  if (actionNature === "physical" && hasImmobileConstructAnatomy(session, participantId)) {
    throw new Error("An immobile construct cannot make physical attacks on its own");
  }

  const restriction = getSessionAttackRestriction(
    session,
    participantId,
    range,
    actionNature,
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
