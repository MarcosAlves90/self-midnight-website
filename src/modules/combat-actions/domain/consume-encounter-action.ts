import {
  applyEncounterEvent,
  type EncounterActionType,
  type EncounterEvent,
  type EncounterState,
} from "../../encounter-state";
import {
  getSessionActionRestriction,
  type SessionState,
} from "../../session-state";

const ACTION_TYPES: readonly EncounterActionType[] = [
  "standard",
  "move",
  "full",
  "free",
  "reaction",
];

const TURN_ACTION_TYPES: readonly EncounterActionType[] = [
  "standard",
  "move",
  "full",
  "free",
];

export function validateEncounterActionType(
  actionType: unknown,
  message: string,
): void {
  if (!ACTION_TYPES.includes(actionType as EncounterActionType)) {
    throw new Error(message);
  }
}

export function validateTurnActionType(
  actionType: unknown,
  message: string,
): void {
  if (!TURN_ACTION_TYPES.includes(actionType as EncounterActionType)) {
    throw new Error(message);
  }
}

export function assertEncounterActionAllowed(
  participantId: string,
  actionType: EncounterActionType,
  session?: SessionState,
): void {
  validateEncounterActionType(actionType, "encounter action type is invalid");
  if (session !== undefined) {
    const restriction = getSessionActionRestriction(session, participantId);
    if (restriction === "stunned") {
      throw new Error("stunned participant cannot take any action");
    }
    if (
      restriction === "dazed" &&
      (actionType === "move" || actionType === "full")
    ) {
      throw new Error("dazed participant cannot take move or full action");
    }
  }
}

export function consumeEncounterAction(
  encounter: EncounterState,
  participantId: string,
  actionType: EncounterActionType,
  session?: SessionState,
): { encounter: EncounterState; action: EncounterEvent } {
  assertEncounterActionAllowed(participantId, actionType, session);
  const action: EncounterEvent = {
    type: "spend-action",
    participantId,
    actionType,
  };
  const applied = applyEncounterEvent(encounter, action);
  return { encounter: applied.state, action };
}

export function assertEncounterCureAvailable(
  encounter: EncounterState,
  participantId: string,
): void {
  const turnKey = `${encounter.round}:${encounter.activeParticipantId}`;
  if (encounter.cureUseTurnByParticipant?.[participantId] === turnKey) {
    throw new Error("power cure can only be used once per turn");
  }
}

export function consumeEncounterCureAction(
  encounter: EncounterState,
  participantId: string,
  actionType: EncounterActionType,
): { encounter: EncounterState; action: EncounterEvent } {
  assertEncounterCureAvailable(encounter, participantId);
  const turnKey = `${encounter.round}:${encounter.activeParticipantId}`;

  const consumed = consumeEncounterAction(encounter, participantId, actionType);
  const recorded = applyEncounterEvent(consumed.encounter, {
    type: "record-cure-use",
    participantId,
    turnKey,
  });
  return { encounter: recorded.state, action: consumed.action };
}

export function consumeEncounterCureRetryAction(
  encounter: EncounterState,
  participantId: string,
  actionType: EncounterActionType,
): { encounter: EncounterState; action: EncounterEvent } {
  const turnKey = `${encounter.round}:${encounter.activeParticipantId}`;
  if (encounter.cureUseTurnByParticipant?.[participantId] !== turnKey) {
    throw new Error("power cure retry requires a failed Cure in this turn");
  }
  return consumeEncounterAction(encounter, participantId, actionType);
}
