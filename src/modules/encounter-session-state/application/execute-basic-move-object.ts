import { canSustainObjectEffect } from "./project-object-toughness";
import type { CharacterDocument } from "@/lib/types/character";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { applyEncounterEvent, getEncounterParticipantUserId, isCreatedObjectParticipant, isLineOfEffectBlocked, isValidEncounterPosition, type EncounterPosition, type EncounterState } from "@/modules/encounter-state";
import { getPowerEffectProfile } from "@/modules/powers";
import { hasSuppressedActivePower } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import { assertBasicMoveObjectCapacity } from "@/modules/power-uses/domain/object-effect-capacity";
import { getInanimateObjectDamageStatus, type SessionState } from "@/modules/session-state";
import { assessDirectSpatialTarget, getDirectPowerRangeProfile } from "./spatial-target-eligibility";
import { checkDirectDamageRange } from "./check-direct-damage-range";

export interface BasicMoveObjectCommand {
  type: "basic-move-object";
  participantId: string;
  targetId: string;
  powerId: string;
  destination: EncounterPosition;
  expectedVersion: number;
}

/** Deluxe pp.171–172. The GM adjudicates placement; no damage, throwing, grabbing or sustained levitation. */
export function executeBasicMoveObject(
  state: EncounterState, session: SessionState, version: number, event: BasicMoveObjectCommand, character: CharacterDocument,
): EncounterState {
  if (version !== event.expectedVersion) throw new Error("O encontro mudou. Confirme o movimento novamente.");
  const { participantId, targetId, powerId, destination } = event;
  const actor = Object.hasOwn(state.participants, participantId) ? state.participants[participantId] : undefined;
  const target = Object.hasOwn(state.participants, targetId) ? state.participants[targetId] : undefined;
  if (!state.started || state.activeParticipantId !== participantId || !actor || actor.kind === "object" || !isValidEncounterPosition(actor.position) ||
    actor.characterId !== character.id || getEncounterParticipantUserId(actor) !== character.userId ||
    session.participants[participantId]?.kind !== "character") {
    throw new Error("Mover Objeto exige o próprio turno da ficha vinculada.");
  }
  const objectSession = Object.hasOwn(session.participants, targetId) ? session.participants[targetId] : undefined;
  if (target?.kind !== "object" || objectSession?.kind !== "object" ||
    !isValidEncounterPosition(target.position) || getInanimateObjectDamageStatus(objectSession) === "destroyed") {
    throw new Error("Escolha um objeto inanimado, presente no mapa e não destruído.");
  }
  const created = isCreatedObjectParticipant(state, targetId)
    ? state.sustainedObjectEffects?.find((effect) => effect.kind === "created" && effect.objectId === targetId)
    : undefined;
  if (created && (created.maintainedRound > state.round || state.round > created.maintainedRound + 1 ||
    !canSustainObjectEffect(state, session, created)))
    throw new Error("O objeto criado não está mais sustentado.");
  const power = character.powers.find(({ id }) => id === powerId);
  if (!power || power.effects.length !== 1 || power.effects[0].id !== "mover-objeto" ||
    power.modifiers.length || power.alternatives?.length || power.primaryArrangementName !== undefined ||
    Object.entries(power.effectOptions ?? {}).some(([id, options]) =>
      id !== "mover-objeto" || Object.keys(options ?? {}).some((key) => key !== "rank"))) {
    throw new Error("Selecione um perfil básico verificável de Mover Objeto.");
  }
  const profile = getPowerEffectProfile(power, "mover-objeto");
  if (profile.action !== "padrao" || profile.range !== "distancia" || profile.duration !== "sustentado")
    throw new Error("Este perfil de Mover Objeto precisa ser adjudicado pelo mestre.");
  requireEncounterDevicePowerAvailable(state, session, participantId, powerId);
  if (hasSuppressedActivePower(state.nullifySuppressions, participantId, powerId))
    throw new Error("A fonte do poder está suprimida.");
  if (target.objectMassRank === undefined) throw new Error("O mestre ainda não confirmou a massa deste objeto.");
  assertBasicMoveObjectCapacity(profile.rank, { massRank: target.objectMassRank, unattended: target.heldByParticipantId === undefined });
  const range = getDirectPowerRangeProfile(power, { ...profile, range: "distancia" });
  const spatial = assessDirectSpatialTarget(state, participantId, targetId, range, character.advantages);
  if (spatial.status !== "verified") throw new Error(spatial.message);
  if (!isValidEncounterPosition(destination) ||
    !checkDirectDamageRange(actor.position, destination, range).eligible ||
    isLineOfEffectBlocked(target.position, destination, state.lineOfEffectBlockers) ||
    isLineOfEffectBlocked(actor.position, destination, state.lineOfEffectBlockers) ||
    Object.values(state.participants).some(({ position }) => position?.x === destination.x && position.y === destination.y)) {
    throw new Error("Escolha um destino livre, desimpedido e dentro do alcance.");
  }
  const spent = applyEncounterEvent(state, {
    type: "spend-action", participantId, actionType: "standard", actionNature: "physical",
  }, session).state;
  // Create is stationary under its own effect. Another power can move it (Deluxe p.154).
  if (created) return {
    ...spent, participants: { ...spent.participants, [targetId]: {
      ...target, position: { x: destination.x, y: destination.y },
    } },
  };
  return applyEncounterEvent(spent, { type: "set-position", participantId: targetId, position: destination }, session).state;
}
