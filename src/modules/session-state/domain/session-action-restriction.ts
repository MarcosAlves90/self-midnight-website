import { getImposedActionConditions } from "./session-agency";
import { isMeditativeTrance } from "./meditative-trance";
import type {
  EncounterActionType,
  EncounterActionNature,
} from "../../encounter-state/domain/types";
import { getSessionMovementRestriction, hasImmobileConstructAnatomy } from "./session-movement-restriction";
import type { SessionState } from "./types";
import {
  isDazedCondition,
  isEntrancedCondition,
  isIncapacitatingCondition,
  isTerminalCondition,
  isParalyzedCondition,
  isStunnedCondition,
  isSurprisedCondition,
} from "./condition-implications";
import { isAsleepCondition } from "./sleep-condition";
import { hasSessionDebilitatedAbility } from "./session-debilitated-ability";

const STUNNED_DEBILITATED_ABILITY_IDS = ["FOR", "VIG", "AGI", "DES"] as const;

export type SessionActionRestriction = "none" | "dazed" | "stunned";

export function getSessionActionRestriction(
  session: SessionState,
  participantId: string,
): SessionActionRestriction {
  const participant = session.participants[participantId];
  if (
    participant?.conditions.some(
      (condition) =>
        isStunnedCondition(condition.conditionId) ||
        isEntrancedCondition(condition.conditionId) ||
        isMeditativeTrance(condition) ||
        isSurprisedCondition(condition.conditionId) ||
        isAsleepCondition(condition.conditionId) ||
        isIncapacitatingCondition(condition.conditionId) || isTerminalCondition(condition.conditionId),
    ) ||
    STUNNED_DEBILITATED_ABILITY_IDS.some((abilityId) =>
      hasSessionDebilitatedAbility(session, participantId, abilityId),
    )
  ) {
    return "stunned";
  }
  if (
    participant?.conditions.some((condition) =>
      isDazedCondition(condition.conditionId),
    ) ||
    hasSessionDebilitatedAbility(session, participantId, "LUT")
  ) {
    return "dazed";
  }
  return "none";
}

export class SessionActionRestrictionError extends Error {}

/** Admission for voluntary choices, not a test of physical capacity. */
export function assertVoluntarySessionAgency(session: SessionState, participantId: string): void {
  if (getImposedActionConditions(session, participantId).length)
    throw new SessionActionRestrictionError("Ação imposta: o mestre precisa confirmar a escolha do controlador.");
}

/** Shared condition gate for direct commands and higher-level combat actions. */
export function assertSessionActionAllowed(
  session: SessionState | undefined,
  participantId: string,
  actionType: EncounterActionType,
  actionNature?: EncounterActionNature,
): void {
  if (session === undefined) return;
  assertVoluntarySessionAgency(session, participantId);

  const restriction = getSessionActionRestriction(session, participantId);
  if (restriction === "stunned") {
    throw new SessionActionRestrictionError(
      "stunned participant cannot take any action",
    );
  }
  if (
    restriction === "dazed" &&
    (actionType === "move" || actionType === "full")
  ) {
    throw new SessionActionRestrictionError(
      "dazed participant cannot take move or full action",
    );
  }
  if (actionNature === "physical" && hasImmobileConstructAnatomy(session, participantId)) {
    throw new SessionActionRestrictionError("An immobile construct cannot take physical actions on its own");
  }
  if (
    actionNature === "physical" &&
    session.participants[participantId]?.conditions.some((condition) =>
      isParalyzedCondition(condition.conditionId),
    )
  ) {
    throw new SessionActionRestrictionError(
      "paralyzed participant cannot take physical action",
    );
  }
  if (
    actionType === "move" &&
    getSessionMovementRestriction(session, participantId, { ignoreConstructAnatomy: actionNature === "mental" }) === "immobile"
  ) {
    throw new SessionActionRestrictionError(
      "immobile participant cannot take move action",
    );
  }
}
