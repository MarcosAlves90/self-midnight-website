import {
  applyEncounterEvent,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  applySessionEvent,
  getSessionActionRestriction,
  isProneCondition,
  isParalyzedCondition,
  type SessionState,
} from "@/modules/session-state";

/** Game action, not an arbitrary client-supplied condition or a token reposition. */
export function getDropProneBlockReason(
  encounter: EncounterState,
  session: SessionState,
  participantId: string,
): string | null {
  if (!encounter.started || encounter.activeParticipantId !== participantId) {
    return "Só é possível deitar-se durante o próprio turno.";
  }
  const participant = encounter.participants[participantId];
  const combatant = session.participants[participantId];
  if (
    !participant ||
    participant.kind === "object" ||
    !combatant ||
    combatant.kind === "object"
  ) {
    return "A ação exige um participante personagem com estado de combate.";
  }
  if (
    combatant.conditions.some((condition) =>
      isProneCondition(condition.conditionId),
    )
  ) {
    return "O personagem já está Caído.";
  }
  if (
    getSessionActionRestriction(session, participantId) === "stunned" ||
    combatant.conditions.some(
      (condition) =>
        isParalyzedCondition(condition.conditionId) ||
        [
          "entranced",
          "transe",
          "em-transe",
          "compelled",
          "compulsao",
          "controlled",
          "controlado",
        ].includes(condition.conditionId),
    )
  ) {
    return "O personagem não pode escolher esta ação física no estado atual.";
  }
  return null;
}

/** Handbook pp. 19, 247: free to drop in place; the condition lasts until the character gets up. */
export function executeDropProne(
  encounter: EncounterState,
  session: SessionState,
  participantId: string,
): { encounter: EncounterState; session: SessionState } {
  const reason = getDropProneBlockReason(encounter, session, participantId);
  if (reason) throw new Error(reason);
  const action = applyEncounterEvent(
    encounter,
    {
      type: "spend-action",
      participantId,
      actionType: "free",
      actionNature: "physical",
    },
    session,
  );
  const nextSession = applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: `drop-prone:${participantId}`,
      participantId,
      conditionId: "prone",
      label: "Caído",
      components: ["hindered"],
      source: "drop-prone",
      duration: { kind: "until-recovery" },
    },
  });
  return { encounter: action.state, session: nextSession.state };
}
