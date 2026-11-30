import type { CharacterDocument } from "@/lib/types/character";
import { hasPositiveAdvantage } from "@/modules/advantages";
import { listDrawableSessionWeapons } from "@/modules/character-assets/domain/session-equipment";
import { consumeEncounterAction } from "@/modules/combat-actions/domain/consume-encounter-action";
import type { EncounterState } from "@/modules/encounter-state";
import { applySessionEvent, type SessionState } from "@/modules/session-state";

export interface DrawSessionWeaponRequest {
  participantId: string;
  assetId: string;
}

/** Deluxe Hero's Handbook, p. 139: Quick Draw changes cost, not availability. */
export function executeDrawSessionWeapon(
  encounter: EncounterState,
  session: SessionState,
  request: DrawSessionWeaponRequest,
  character: Pick<CharacterDocument, "id" | "advantages">,
): {
  encounter: EncounterState;
  session: SessionState;
  actionType: "free" | "move";
} {
  const { participantId, assetId } = request;
  const participant = Object.hasOwn(encounter.participants, participantId)
    ? encounter.participants[participantId]
    : undefined;
  if (
    !encounter.started ||
    encounter.activeParticipantId !== participantId ||
    !participant ||
    participant.kind === "object" ||
    participant.characterId !== character.id
  ) {
    throw new Error("Só é possível sacar uma arma no turno da ficha vinculada.");
  }
  if (!listDrawableSessionWeapons(session, participantId).some(({ id }) => id === assetId)) {
    throw new Error("A arma precisa estar guardada e disponível no equipamento.");
  }
  const actionType = hasPositiveAdvantage(character.advantages, "sacar_rapido")
    ? "free"
    : "move";
  const nextSession = applySessionEvent(session, {
    type: "adjudicate-session-equipment",
    participantId,
    assetId,
    mode: "ready",
  }).state;
  const { encounter: nextEncounter } = consumeEncounterAction(
    encounter,
    participantId,
    actionType,
    session,
    undefined,
    "physical",
  );

  return { encounter: nextEncounter, session: nextSession, actionType };
}
