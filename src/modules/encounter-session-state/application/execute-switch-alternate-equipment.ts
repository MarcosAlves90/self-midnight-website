import type { CharacterDocument } from "@/lib/types/character";
import { SessionEquipmentRejected } from "@/modules/character-assets/domain/session-equipment";
import { consumeEncounterAction } from "@/modules/combat-actions/domain/consume-encounter-action";
import type { EncounterState } from "@/modules/encounter-state";
import { getCurrentTurnKey } from "@/modules/power-uses/domain/execute-power-attack";
import { applySessionEvent, type SessionState } from "@/modules/session-state";

export interface SwitchAlternateEquipmentRequest {
  participantId: string;
  assetId: string;
}

/** Ordinary handheld Alternate Equipment only; the GM establishes that the group is on hand. */
export function executeSwitchAlternateEquipment(
  encounter: EncounterState,
  session: SessionState,
  request: SwitchAlternateEquipmentRequest,
  character: Pick<CharacterDocument, "id">,
) {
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
  )
    throw new SessionEquipmentRejected(
      "Troque a opção de equipamento no turno da ficha vinculada.",
    );
  const next = applySessionEvent(session, {
    type: "adjudicate-session-equipment",
    participantId,
    assetId,
    mode: "ready",
    equipmentSwitchTurnKey: getCurrentTurnKey(encounter),
  }).state;
  const { encounter: updated } = consumeEncounterAction(
    encounter,
    participantId,
    "free",
    session,
    undefined,
    "physical",
  );
  return { encounter: updated, session: next, actionType: "free" as const };
}
