import type { CharacterDocument } from "@/lib/types/character";
import { applyEncounterEvent, getEncounterParticipantUserId, type EncounterPosition, type EncounterState } from "@/modules/encounter-state";
import { mediumAlongConfirmedPath } from "@/modules/encounter-state/domain/confirmed-movement-terrain";
import { findEncounterGrabHold, projectEncounterGrabMovement } from "@/modules/encounter-state/domain/grab-maneuver";
import { createMaintainedMovementOptions } from "@/modules/power-uses/domain/maintained-movement";
import { movementEffectSourceAvailable } from "@/modules/power-uses/domain/movement-effect-session";
import { resolveTerrainMovementRank } from "@/modules/power-uses/domain/terrain-movement-rank";
import { getSessionMovementRestriction, isImmobileCondition, isParalyzedCondition, isProneCondition, isHinderedCondition, type SessionState } from "@/modules/session-state";
import { getEnvironmentSpeedReduction } from "./execute-scene-environment";
import { assertGrabMovementPath } from "./grab-movement";
import { getCombatMovementFeet, getGroundMovementRank } from "./prepare-ground-charge";

export interface TerrainMovementCommand {
  type: "terrain-movement";
  participantId: string;
  powerId: string;
  destination: EncounterPosition;
  expectedVersion: number;
}

/** Deluxe pp.151, 161, 173, 180 & 183. One planar move. No waves, prone traversal or persistent tunnels are inferred. */
export function executeTerrainMovement(
  state: EncounterState, session: SessionState, version: number, event: TerrainMovementCommand, character: CharacterDocument,
): EncounterState {
  if (version !== event.expectedVersion) throw new Error("O encontro mudou. Recarregue antes de mover.");
  const { participantId, powerId, destination } = event;
  const actor = Object.hasOwn(state.participants, participantId) ? state.participants[participantId] : undefined;
  const row = Object.hasOwn(session.participants, participantId) ? session.participants[participantId] : undefined;
  if (!state.started || state.activeParticipantId !== participantId || !actor?.position ||
    row?.kind !== "character" || actor.kind === "object" || actor.vehicleProfile || actor.vehicleAssetId ||
    actor.ridingVehicleParticipantId || actor.characterId !== character.id ||
    getEncounterParticipantUserId(actor) !== character.userId) {
    throw new Error("O deslocamento exige a ficha vinculada no próprio turno e fora de veículo.");
  }
  const fresh = createMaintainedMovementOptions(character.powers).find((option) => option.powerId === powerId);
  const held = row.movementEffects?.find((option) => option.powerId === powerId);
  if (!fresh || !held || held.status !== "active" ||
    (fresh.effectId === "alongamento") ||
    fresh.effectId !== held.effectId || fresh.mode !== held.mode || fresh.rank !== held.rank || fresh.duration !== held.duration ||
    (held.duration === "sustentado" && (held.maintainedRound === undefined || held.maintainedRound > state.round ||
      state.round > held.maintainedRound + 1)) ||
    !movementEffectSourceAvailable(session, participantId, powerId, state.nullifySuppressions)) {
    throw new Error("Ative um poder de deslocamento verificável, com a fonte disponível.");
  }
  const grab = projectEncounterGrabMovement(state, session, participantId);
  const conditions = row.conditions.flatMap(({ conditionId, components }) => [conditionId, ...components]);
  const restriction = getSessionMovementRestriction(session, participantId);
  if (findEncounterGrabHold(state, participantId) || grab === "immobile" || restriction === "immobile" ||
    conditions.some((id) => isImmobileCondition(id) || isParalyzedCondition(id) || isProneCondition(id))) {
    throw new Error("O personagem não pode usar esse deslocamento no estado atual.");
  }
  const medium = mediumAlongConfirmedPath(state.confirmedMovementZones ?? [], actor.position, destination);
  const movement = fresh.effectId === "natacao" || fresh.effectId === "escavacao"
    ? resolveTerrainMovementRank(fresh.effectId, fresh.rank, [medium])
    : fresh.mode === "water-walk" && medium === "water"
      ? { status: "verified" as const, rank: getGroundMovementRank(character, {
          session, participantId, suppressions: state.nullifySuppressions,
        }) }
      : (fresh.mode === "ground" && medium === "open-ground") || (fresh.mode === "flight" && medium === "open-air")
        ? { status: "verified" as const, rank: fresh.rank }
        : undefined;
  if (movement?.status !== "verified") throw new Error("O caminho precisa estar numa região compatível confirmada pelo mestre.");
  const hindered = grab === "hindered" || restriction === "hindered" || conditions.some(isHinderedCondition);
  const environmentalReduction = getEnvironmentSpeedReduction(state, session, actor.position, destination);
  const maxFeet = getCombatMovementFeet(movement.rank, environmentalReduction + (hindered ? 1 : 0));
  assertGrabMovementPath(state, actor.position, destination, maxFeet);
  if (Object.values(state.participants).some((other) =>
    other.id !== participantId && other.position?.x === destination.x && other.position.y === destination.y)) {
    throw new Error("O destino já está ocupado.");
  }
  const spent = applyEncounterEvent(state, {
    type: "spend-action", participantId, actionType: "move", actionNature: "physical",
  }, session).state;
  const moved = applyEncounterEvent(spent, { type: "set-position", participantId, position: destination }, session).state;
  const dx = BigInt(destination.x) - BigInt(actor.position.x);
  const dy = BigInt(destination.y) - BigInt(actor.position.y);
  const fullSpeed = maxFeet > 0 && dx * dx + dy * dy === BigInt(maxFeet) ** BigInt(2);
  const previous = moved.verifiedMovementByParticipant?.[participantId];
  return { ...moved, verifiedMovementByParticipant: { ...moved.verifiedMovementByParticipant,
    [participantId]: { round: state.round, mode: fresh.mode, fullSpeed: fullSpeed ||
      (previous?.round === state.round && previous.mode === fresh.mode && previous.fullSpeed) },
  } };

}
