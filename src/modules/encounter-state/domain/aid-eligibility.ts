import { arePositionsAdjacent, isLineOfEffectBlocked, isValidEncounterPosition } from "./area-geometry";
import type { EncounterState } from "./types";

export function canReachForAid(state: EncounterState, participantId: string, targetId: string): boolean {
  if (participantId === targetId || !Object.hasOwn(state.participants, participantId) ||
      !Object.hasOwn(state.participants, targetId)) return false;
  const actor = state.participants[participantId];
  const target = state.participants[targetId];
  return [actor, target].every((row) => !!row.characterId && row.kind !== "object" &&
      !row.vehicleAssetId && !row.ridingVehicleParticipantId) &&
    isValidEncounterPosition(actor.position) && isValidEncounterPosition(target.position) &&
    arePositionsAdjacent(actor.position, target.position) &&
    !isLineOfEffectBlocked(actor.position, target.position, state.lineOfEffectBlockers);
}
