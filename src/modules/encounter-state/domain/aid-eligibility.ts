import { isLineOfEffectBlocked, isValidEncounterPosition } from "./area-geometry";
import type { EncounterState } from "./types";

export function canReachForAid(
  state: EncounterState, participantId: string, targetId: string, reachFeet?: number,
): boolean {
  if (participantId === targetId || !Object.hasOwn(state.participants, participantId) ||
      !Object.hasOwn(state.participants, targetId)) return false;
  const actor = state.participants[participantId];
  const target = state.participants[targetId];
  return [actor, target].every((row) => !!row.characterId && row.kind !== "object" &&
      !row.vehicleAssetId && !row.ridingVehicleParticipantId) &&
    isValidEncounterPosition(actor.position) && isValidEncounterPosition(target.position) &&
    (reachFeet === undefined ||
      (target.position.x - actor.position.x) ** 2 + (target.position.y - actor.position.y) ** 2 <= reachFeet ** 2) &&
    !isLineOfEffectBlocked(actor.position, target.position, state.lineOfEffectBlockers);
}
