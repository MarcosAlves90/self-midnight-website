import type { CharacterDocument } from "@/lib/types/character";
import { hasPositiveAdvantage } from "@/modules/advantages";
import {
  applyEncounterEvent,
  getEncounterParticipantUserId,
  isValidEncounterPosition,
  type EncounterPosition,
  type EncounterState,
} from "@/modules/encounter-state";
import { findEncounterGrabHold, projectEncounterGrabMovement } from "@/modules/encounter-state/domain/grab-maneuver";
import { getMoveBySequence, isMoveByDistanceAllowed } from "@/modules/encounter-state/domain/move-by";
import { assertSessionActionAllowed } from "@/modules/session-state/domain/session-action-restriction";
import {
  getSessionActionRestriction,
  isParalyzedCondition,
  isProneCondition,
  type SessionState,
} from "@/modules/session-state";
import { getEnvironmentSpeedReduction } from "./execute-scene-environment";
import { assertGrabMovementPath } from "./grab-movement";
import { getCombatMovementFeet, getGroundMovementRank } from "./prepare-ground-charge";

export interface MoveByActionRequest {
  participantId: string;
  phase: "before" | "after";
  destination: EncounterPosition;
}

function assertOpenFootPath(
  encounter: EncounterState,
  participantId: string,
  from: EncounterPosition,
  destination: EncounterPosition,
  maximumFeet: number,
): void {
  assertGrabMovementPath(encounter, from, destination, maximumFeet);
  if (Object.values(encounter.participants).some((row) =>
    row.id !== participantId && row.position?.x === destination.x && row.position.y === destination.y,
  )) throw new Error("O destino já está ocupado.");
}

/** Deluxe Hero's Handbook p. 139: one move split around a standard action. */
export function executeMoveByAction(
  encounter: EncounterState,
  session: SessionState,
  request: MoveByActionRequest,
  sheet: CharacterDocument,
): EncounterState {
  const { participantId, phase, destination } = request;
  const actor = Object.hasOwn(encounter.participants, participantId) ? encounter.participants[participantId] : undefined;
  if (
    !encounter.started || encounter.activeParticipantId !== participantId ||
    !actor?.characterId || actor.kind === "object" ||
    actor.characterId !== sheet.id || getEncounterParticipantUserId(actor) !== sheet.userId ||
    session.participants[participantId]?.kind !== "character"
  ) throw new Error("Mover por Ação exige o turno da ficha vinculada.");
  if (phase !== "before" && phase !== "after")
    throw new Error("A etapa de Mover por Ação é inválida.");
  if (!hasPositiveAdvantage(sheet.advantages, "mover_por_acao"))
    throw new Error("A ficha não possui a vantagem Mover por Ação.");

  const position = actor.position;
  const movement = projectEncounterGrabMovement(encounter, session, participantId);
  if (!isValidEncounterPosition(position) || !isValidEncounterPosition(destination) ||
    actor.ridingVehicleParticipantId || (actor.vehicleAssetId && actor.vehicleControlMode !== "remote") ||
    findEncounterGrabHold(encounter, participantId) || movement === "immobile" ||
    getSessionActionRestriction(session, participantId) !== "none" ||
    session.participants[participantId].conditions.some(({ conditionId }) =>
      isProneCondition(conditionId) || isParalyzedCondition(conditionId))
  ) throw new Error("O personagem não pode dividir o movimento no estado atual.");
  assertSessionActionAllowed(session, participantId, "move", "physical");
  const environmentalReduction = getEnvironmentSpeedReduction(encounter, session, position, destination);
  const currentMaximumFeet = getCombatMovementFeet(
    getGroundMovementRank(sheet, { session, participantId, suppressions: encounter.nullifySuppressions }),
    environmentalReduction + (movement === "hindered" ? 1 : 0),
  );
  const pending = getMoveBySequence(encounter, participantId);
  if (phase === "before") {
    if (pending || (encounter.actionsByParticipant[participantId]?.standard ?? 0) < 1)
      throw new Error("É preciso ter a ação padrão disponível antes do primeiro trecho.");
    if (currentMaximumFeet < 2) throw new Error("O deslocamento atual não comporta dois trechos.");
    assertOpenFootPath(encounter, participantId, position, destination, currentMaximumFeet - 1);
    const spent = applyEncounterEvent(encounter, {
      type: "spend-action", participantId, actionType: "move", actionNature: "physical",
    }, session).state;
    const moved = applyEncounterEvent(spent, { type: "set-position", participantId, position: destination }, session).state;
    return {
      ...moved,
      moveBySequence: {
        participantId, round: encounter.round,
        from: { ...position }, intermediate: { ...destination },
        maximumFeet: currentMaximumFeet, standardUsed: false,
      },
    };
  }
  if (!pending?.standardUsed ||
    pending.intermediate.x !== position.x || pending.intermediate.y !== position.y)
    throw new Error("Faça a ação padrão entre os dois trechos de movimento.");
  const maxFeet = Math.min(currentMaximumFeet, pending.maximumFeet);
  assertOpenFootPath(encounter, participantId, position, destination, maxFeet);
  if (!isMoveByDistanceAllowed(pending.from, pending.intermediate, destination, maxFeet))
    throw new Error(`Os dois trechos juntos ultrapassam o limite de ${maxFeet} pés.`);
  return applyEncounterEvent(encounter, {
    type: "set-position", participantId, position: destination,
  }, session).state;
}
