import type { EncounterState } from "@/modules/encounter-state";
import { executeExtraEffortAction } from "@/modules/extra-effort-uses";
import {
  getSessionActionRestriction,
  type SessionState,
} from "@/modules/session-state";

export function encounterExtraEffortTurnKey(
  round: number,
  participantId: string,
) {
  return `${round}:${participantId}`;
}

export function canUseEncounterExtraAction(
  state: EncounterState,
  session: SessionState | undefined,
  participantId: string,
) {
  const participant = session?.participants[participantId];
  return Boolean(
    state.started &&
    state.activeParticipantId === participantId &&
    session &&
    participant &&
    participant.kind === "character" &&
    participant.extraEffort.usedTurnKey !==
      encounterExtraEffortTurnKey(state.round, participantId) &&
    getSessionActionRestriction(session, participantId) === "none",
  );
}

export function resolveEncounterExtraAction(
  state: EncounterState,
  session: SessionState | undefined,
  participantId: string,
  expectedRound: number,
) {
  if (
    expectedRound !== state.round ||
    !session ||
    !canUseEncounterExtraAction(state, session, participantId)
  ) {
    throw new Error(
      "Ação extra indisponível: confira o turno, as condições e o uso de Esforço Extra.",
    );
  }
  // Deluxe Hero's Handbook, Extra Effort: Action and Cost of Extra Effort.
  return executeExtraEffortAction(state, session, {
    participantId,
    turnKey: encounterExtraEffortTurnKey(state.round, participantId),
    actionType: "standard",
  });
}
