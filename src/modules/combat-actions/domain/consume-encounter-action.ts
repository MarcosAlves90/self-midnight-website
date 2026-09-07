import {
  assertEncounterReactionTriggerRecorded,
  applyEncounterEvent,
  assertEncounterTeamAttackAllowed,
  validateEncounterActionNature,
  type EncounterActionType,
  type EncounterActionNature,
  type EncounterReactionTrigger,
  type EncounterEvent,
  type EncounterState,
  validateEncounterReactionTrigger,
} from "../../encounter-state";
import {
  getSessionActionRestriction,
  getSessionMovementRestriction,
  isParalyzedCondition,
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
  encounter: EncounterState,
  participantId: string,
  actionType: EncounterActionType,
  session?: SessionState,
  reactionTrigger?: EncounterReactionTrigger,
  actionNature?: EncounterActionNature,
): void {
  let reactionTriggerToRecord: EncounterReactionTrigger | undefined;
  validateEncounterActionType(actionType, "encounter action type is invalid");
  validateEncounterActionNature(actionNature);
  if (actionType === "reaction") {
    if (reactionTrigger === undefined) {
      throw new Error("reaction trigger is required");
    }
    validateEncounterReactionTrigger(reactionTrigger);
    if (reactionTrigger.participantId !== participantId) {
      throw new Error(
        "reaction trigger participant does not match action participant",
      );
    }
    reactionTriggerToRecord = reactionTrigger;
  } else if (reactionTrigger !== undefined) {
    throw new Error("reaction trigger is only valid for reaction actions");
  }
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
    if (
      actionNature === "physical" &&
      session.participants[participantId]?.conditions.some((condition) =>
        isParalyzedCondition(condition.conditionId),
      )
    ) {
      throw new Error("paralyzed participant cannot take physical action");
    }
    if (
      actionType === "move" &&
      getSessionMovementRestriction(session, participantId) === "immobile"
    ) {
      throw new Error("immobile participant cannot take move action");
    }
  }
  if (reactionTriggerToRecord !== undefined) {
    assertEncounterReactionTriggerRecorded(encounter, reactionTriggerToRecord);
  }
}

export function consumeEncounterAction(
  encounter: EncounterState,
  participantId: string,
  actionType: EncounterActionType,
  session?: SessionState,
  reactionTrigger?: EncounterReactionTrigger,
  actionNature?: EncounterActionNature,
): { encounter: EncounterState; action: EncounterEvent } {
  assertEncounterActionAllowed(
    encounter,
    participantId,
    actionType,
    session,
    reactionTrigger,
    actionNature,
  );
  const action: EncounterEvent = {
    type: "spend-action",
    participantId,
    actionType,
    ...(actionNature === undefined ? {} : { actionNature }),
    ...(reactionTrigger === undefined ? {} : { reactionTrigger }),
  };
  const applied = applyEncounterEvent(encounter, action);
  return { encounter: applied.state, action };
}

export function consumeTeamAttackActions(
  encounter: EncounterState,
  participantIds: readonly string[],
  session?: SessionState,
  actionNature?: EncounterActionNature,
): { encounter: EncounterState; action: EncounterEvent } {
  assertEncounterTeamAttackAllowed(encounter, participantIds);
  for (const participantId of participantIds) {
    assertEncounterActionAllowed(
      encounter,
      participantId,
      "standard",
      session,
      undefined,
      actionNature,
    );
  }
  const action: EncounterEvent = {
    type: "spend-team-attack",
    participantIds: [...participantIds],
    actionType: "standard",
    ...(actionNature === undefined ? {} : { actionNature }),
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
