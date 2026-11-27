import {
  applyEncounterEvent,
  isLineOfEffectBlocked,
  isValidEncounterPosition,
  type EncounterPosition,
  type EncounterState,
} from "@/modules/encounter-state";
import { projectEncounterGrabMovement, findEncounterGrabHold } from "@/modules/encounter-state/domain/grab-maneuver";
import {
  isParalyzedCondition,
  isProneCondition,
  type SessionState,
} from "@/modules/session-state";

// Handbook p. 246; normal ground speed is rank 0 (30 ft) and Hindered
// halves it. No power/vehicle movement mode or posture is inferred.
export function prepareGroundCharge(
  encounter: EncounterState,
  session: SessionState,
  actorId: string,
  targetId: string,
  destination: EncounterPosition,
) {
  const actor = encounter.participants[actorId];
  const target = encounter.participants[targetId];
  const from = actor?.position;
  const targetPosition = target?.position;
  if (
    !isValidEncounterPosition(from) ||
    !isValidEncounterPosition(targetPosition) ||
    !isValidEncounterPosition(destination)
  ) {
    throw new Error(
      "A Investida exige atacante, alvo e destino posicionados no mapa.",
    );
  }
  if (
    actor.ridingVehicleParticipantId ||
    (actor.vehicleAssetId && actor.vehicleControlMode !== "remote")
  ) {
    throw new Error("O modo disponível de Investida é a pé, sem veículo.");
  }
  const movement = projectEncounterGrabMovement(encounter, session, actorId);
  if (findEncounterGrabHold(encounter, actorId))
    throw new Error("Solte o alvo antes de fazer uma Investida.");
  if (
    movement === "immobile" ||
    session.participants[actorId]?.conditions.some(
      ({ conditionId }) =>
        isProneCondition(conditionId) || isParalyzedCondition(conditionId),
    )
  ) {
    throw new Error("O atacante não pode se deslocar para uma Investida.");
  }

  // Exact comparison on the integer-foot map: the supported path is the
  // straight segment towards the target, never backward or beyond it.
  const dx = BigInt(destination.x) - BigInt(from.x);
  const dy = BigInt(destination.y) - BigInt(from.y);
  const tx = BigInt(targetPosition.x) - BigInt(from.x);
  const ty = BigInt(targetPosition.y) - BigInt(from.y);
  const dot = dx * tx + dy * ty;
  if (dx * ty !== dy * tx || dot <= BigInt(0) || dot > tx * tx + ty * ty) {
    throw new Error(
      "O destino da Investida deve avançar em linha reta em direção ao alvo.",
    );
  }
  const maxFeet = BigInt(movement === "hindered" ? 15 : 30);
  if (dx * dx + dy * dy > maxFeet * maxFeet) {
    throw new Error(`A Investida a pé ultrapassa o limite de ${maxFeet} pés.`);
  }
  if (
    isLineOfEffectBlocked(from, destination, encounter.lineOfEffectBlockers) ||
    isLineOfEffectBlocked(
      destination,
      targetPosition,
      encounter.lineOfEffectBlockers,
    )
  ) {
    throw new Error(
      "Um obstáculo bloqueia o trajeto ou o ataque da Investida.",
    );
  }

  return {
    encounter: applyEncounterEvent(
      encounter,
      {
        type: "set-position",
        participantId: actorId,
        position: destination,
      },
      session,
    ).state,
    from: { ...from },
    to: { ...destination },
  };
}
