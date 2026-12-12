import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "@/modules/check-resolution";
import { applyEncounterEvent, getEncounterParticipantUserId, type EncounterPosition, type EncounterState } from "@/modules/encounter-state";
import { arePositionsAdjacent, isValidEncounterPosition } from "@/modules/encounter-state/domain/area-geometry";
import { findEncounterGrabHold, projectEncounterGrabMovement } from "@/modules/encounter-state/domain/grab-maneuver";
import {
  getRoundMovementMilliFeet, getTakedownWindow, isEncounterMinion, measureMovementMilliFeet,
} from "@/modules/encounter-state/domain/takedown";
import { assertSessionAttackAllowed, getSessionActionRestriction, isIncapacitatingCondition, isProneCondition, type SessionState } from "@/modules/session-state";
import { assertSessionActionAllowed } from "@/modules/session-state/domain/session-action-restriction";
import { assertGrabMovementPath } from "./grab-movement";
import { getCombatMovementFeet, getGroundMovementRank } from "./prepare-ground-charge";
import type { DirectAttackInterposeContext } from "./interpose-damage";
import { resolveFrozenDirectAttack } from "./resolve-frozen-direct-attack";
import { assessDirectSpatialTarget } from "./spatial-target-eligibility";

export interface TakedownRequest {
  actorId: string;
  targetId: string;
  expectedVersion: number;
  destination?: EncounterPosition;
}

export function isIncapacitatedForTakedown(session: SessionState, id: string): boolean {
  return session.participants[id]?.conditions.some(({ conditionId }) => isIncapacitatingCondition(conditionId)) ?? false;
}

export function listTakedownTargetIds(encounter: EncounterState, session: SessionState, actorId: string, version: number) {
  const window = getTakedownWindow(encounter, actorId, version);
  if (!window) return [];
  return Object.values(encounter.participants).filter((participant) =>
    participant.id !== actorId && participant.id !== window.priorTargetId &&
    isEncounterMinion(encounter, participant.id) &&
    session.participants[participant.id]?.kind === "character" &&
    !isIncapacitatedForTakedown(session, participant.id) && isValidEncounterPosition(participant.position) &&
    (window.ranks === 2 || (
      arePositionsAdjacent(window.priorPosition, participant.position) &&
      assessDirectSpatialTarget(encounter, actorId, participant.id, window.range, []).status === "verified"
    )),
  ).map(({ id }) => id);
}

/** Deluxe p. 140: repeat only after a newly incapacitated minion. Rank one
 * needs an adjacent target, rank two may move inside the complete round budget. */
export function executeTakedown(
  encounter: EncounterState, session: SessionState, request: TakedownRequest,
  actorSheet: CharacterDocument, targetSheet: CharacterDocument, roll: D20Roller,
  interpose?: DirectAttackInterposeContext,
  observeOwnAttackFace?: (face: number) => void,
) {
  assertEncounterMutationAllowed(encounter);
  const { actorId, targetId, expectedVersion, destination } = request;
  const window = getTakedownWindow(encounter, actorId, expectedVersion);
  if (!window) throw new Error("A sequência de Derrubada não está mais disponível.");
  if (!listTakedownTargetIds(encounter, session, actorId, expectedVersion).includes(targetId))
    throw new Error("Escolha outro capanga elegível para Derrubada.");
  const source = encounter.participants[actorId];
  const target = encounter.participants[targetId];
  for (const [row, sheet] of [[source, actorSheet], [target, targetSheet]] as const) {
    if (!row || row.kind === "object" || row.characterId !== sheet.id || getEncounterParticipantUserId(row) !== sheet.userId ||
      row.ridingVehicleParticipantId || (row.vehicleAssetId && row.vehicleControlMode !== "remote"))
      throw new Error("A sequência exige fichas vinculadas fora de veículos.");
  }
  const ranks = actorSheet.advantages.reduce((rank, item) =>
    item.advantageId === "derrubada" && (item.ranks === 1 || item.ranks === 2) ? Math.max(item.ranks, rank) : rank, 0);
  if (ranks < window.ranks) throw new Error("A graduação de Derrubada mudou.");
  assertSessionActionAllowed(session, actorId, "free", "physical");
  assertSessionAttackAllowed(session, actorId, window.range.range, "physical");
  let next = { ...encounter };
  delete next.takedownWindow;
  const alreadyInRange = assessDirectSpatialTarget(encounter, actorId, targetId, window.range, []).status === "verified";
  if (destination !== undefined) {
    const movement = projectEncounterGrabMovement(encounter, session, actorId);
    if (window.ranks !== 2 || alreadyInRange)
      throw new Error("Mover entre ataques exige Derrubada 2 e um alvo fora de alcance da posição atual.");
    if (!isValidEncounterPosition(source.position) || !isValidEncounterPosition(destination) ||
      movement === "immobile" || findEncounterGrabHold(encounter, actorId) ||
      getSessionActionRestriction(session, actorId) !== "none" ||
      session.participants[actorId]?.conditions.some(({ conditionId }) => isProneCondition(conditionId)))
      throw new Error("O combatente não pode se deslocar nesta sequência.");
    const remaining = getCombatMovementFeet(getGroundMovementRank(actorSheet, { session, participantId: actorId, suppressions: encounter.nullifySuppressions }), movement === "hindered" ? 1 : 0) * 1_000 -
      getRoundMovementMilliFeet(encounter, actorId);
    const distance = measureMovementMilliFeet(source.position, destination);
    if (distance <= 0 || distance > remaining) throw new Error("A movimentação total da rodada ultrapassaria a velocidade.");
    assertGrabMovementPath(encounter, source.position, destination, Math.floor(remaining / 1_000) + 1);
    if (Object.values(encounter.participants).some((row) =>
      row.id !== actorId && row.position?.x === destination.x && row.position.y === destination.y))
      throw new Error("O destino está ocupado.");
    next = applyEncounterEvent(next, { type: "set-position", participantId: actorId, position: destination }, session).state;
  }
  if (assessDirectSpatialTarget(next, actorId, targetId, window.range, []).status !== "verified")
    throw new Error("O capanga está fora do alcance do ataque original.");

  const resolved = resolveFrozenDirectAttack({ encounter: next, session, attack: window,
    attackerId: actorId, targetId, target: targetSheet, roller: roll, interpose,
    takedown: { attack: window, ranks: window.ranks, reportFollowUp: true }, observeOwnAttackFace,
  });
  if (resolved.encounter.interposeWindow) {
    return { encounter: { ...resolved.encounter, lastTakedown: {
      actorId, targetId, round: encounter.round, outcome: "hit" as const,
      incapacitated: false, waitingForInterpose: true as const,
    } }, session: resolved.session };
  }
  const incapacitated = resolved.outcome === "hit" && isIncapacitatedForTakedown(resolved.session, targetId);
  const position = resolved.encounter.participants[targetId]?.position;
  let final = resolved.encounter;
  if (incapacitated && isValidEncounterPosition(position) && expectedVersion < Number.MAX_SAFE_INTEGER) {
    const continued = { ...final, takedownWindow: {
      ...window, priorTargetId: targetId, priorPosition: { ...position }, allowedVersion: expectedVersion + 1,
    } };
    if (listTakedownTargetIds(continued, resolved.session, actorId, expectedVersion + 1).length > 0)
      final = continued;
  }
  return { encounter: { ...final, lastTakedown: { actorId, targetId, round: encounter.round,
    outcome: resolved.outcome, incapacitated } }, session: resolved.session };
}
