import type { CharacterDocument } from "@/lib/types/character";
import { hasMatchingEnvironment, type FavoredEnvironmentFocus, type FavoredEnvironmentMode } from "@/modules/advantages/domain/favored-environment";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { getRoundMovementMilliFeet } from "@/modules/encounter-state/domain/takedown";
import { replaceFavoredEnvironmentStance } from "@/modules/session-state/domain/favored-environment-stance";
import type { SessionState } from "@/modules/session-state";

export type FavoredEnvironmentCommand = {
  type: "favored-environment"; expectedVersion: number; participantId: string;
} & (
  | { operation: "choose"; mode: FavoredEnvironmentMode; confirmedEnvironment: FavoredEnvironmentFocus }
  | { operation: "leave" }
);

/** Deluxe p.136. The GM confirms environment at the start of the combatant's turn. */
export function executeFavoredEnvironment(
  encounter: EncounterState, session: SessionState, command: FavoredEnvironmentCommand, sheet: CharacterDocument,
): SessionState {
  assertEncounterMutationAllowed(encounter);
  const { participantId } = command;
  const participant = Object.hasOwn(encounter.participants, participantId) ? encounter.participants[participantId] : undefined;
  const actor = Object.hasOwn(session.participants, participantId) ? session.participants[participantId] : undefined;
  if (!encounter.started || !participant || !actor || participant.kind === "object" || actor.kind === "object" ||
      participant.characterId !== sheet.id || getEncounterParticipantUserId(participant) !== sheet.userId)
    throw new Error("Ambiente Favorito exige uma ficha vinculada a um encontro em andamento.");
  const existing = actor.favoredEnvironmentStance;
  if (command.operation === "leave") {
    if (!existing?.present) throw new Error("O personagem não tem bônus de ambiente ativo.");
    return replaceFavoredEnvironmentStance(session, participantId, { ...existing, present: false });
  }
  if (command.operation !== "choose" || (command.mode !== "attack" && command.mode !== "active-defense") ||
      !hasMatchingEnvironment(sheet.advantages, command.confirmedEnvironment))
    throw new Error("O ambiente confirmado precisa corresponder ao Ambiente Favorito da ficha.");
  const actions = encounter.actionsByParticipant[participantId];
  if (encounter.activeParticipantId !== participantId ||
      !actions || actions.standard !== 1 || actions.move !== 1 || actions.free !== 1 ||
      getRoundMovementMilliFeet(encounter, participantId) !== 0)
    throw new Error("Escolha o bônus no início do turno do personagem, antes de agir.");
  if (existing?.round === encounter.round)
    throw new Error("O bônus de Ambiente Favorito já foi escolhido neste turno.");
  return replaceFavoredEnvironmentStance(session, participantId, {
    round: encounter.round, mode: command.mode, present: true,
  });
}
