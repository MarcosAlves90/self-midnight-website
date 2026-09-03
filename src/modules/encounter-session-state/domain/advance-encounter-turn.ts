import {
  applyEncounterEvent,
  type EncounterState,
} from "../../encounter-state";
import {
  advanceSessionTurnDurations,
  advanceSessionDurations,
  applySessionEvent,
  type SessionState,
} from "../../session-state";

export interface AdvanceEncounterTurnResult {
  encounter: EncounterState;
  session: SessionState;
  activeParticipantId: string;
  fatigueApplied: number;
  roundAdvanced: boolean;
}

function getPendingFatigue(
  session: SessionState,
  participantId: string,
): number {
  return session.participants[participantId]?.extraEffort.pendingFatigue ?? 0;
}

export function advanceEncounterTurn(
  encounter: EncounterState,
  session: SessionState,
): AdvanceEncounterTurnResult {
  const encounterTransition = applyEncounterEvent(encounter, {
    type: "advance-turn",
  });
  const nextEncounter = encounterTransition.state;
  const activeParticipantId = nextEncounter.activeParticipantId;

  if (activeParticipantId === null) {
    throw new Error("encounter turn must have an active participant");
  }

  const endingParticipantId = encounter.activeParticipantId;
  let nextSession =
    endingParticipantId === null
      ? session
      : advanceSessionTurnDurations(session, endingParticipantId);
  const fatigueApplied = getPendingFatigue(nextSession, activeParticipantId);

  if (fatigueApplied > 0) {
    nextSession = applySessionEvent(nextSession, {
      type: "apply-extra-effort-fatigue",
      participantId: activeParticipantId,
    }).state;
  }

  const roundAdvanced = nextEncounter.round > encounter.round;
  if (roundAdvanced) {
    nextSession = advanceSessionDurations(nextSession);
  }

  return {
    encounter: nextEncounter,
    session: nextSession,
    activeParticipantId,
    fatigueApplied,
    roundAdvanced,
  };
}
