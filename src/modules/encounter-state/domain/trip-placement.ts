import {
  arePositionsAdjacent,
  isLineOfEffectBlocked,
  isValidEncounterPosition,
} from "./area-geometry";
import type { EncounterPosition, EncounterState } from "./types";

export function sameTripPosition(first: EncounterPosition, second: EncounterPosition): boolean {
  return first.x === second.x && first.y === second.y;
}

export function canLandInTrip(
  encounter: EncounterState,
  pivot: EncounterPosition,
  fallingId: string,
  current: EncounterPosition,
  landing: unknown,
): landing is EncounterPosition {
  return (
    isValidEncounterPosition(landing) &&
    arePositionsAdjacent(pivot, landing) &&
    !sameTripPosition(pivot, landing) &&
    !isLineOfEffectBlocked(current, landing, encounter.lineOfEffectBlockers) &&
    !isLineOfEffectBlocked(pivot, landing, encounter.lineOfEffectBlockers) &&
    !Object.values(encounter.participants).some(
      (row) => row.id !== fallingId && row.position && sameTripPosition(row.position, landing),
    )
  );
}

export function getTripLandingOptions(
  encounter: EncounterState,
  pivotId: string,
  fallingId: string,
): readonly EncounterPosition[] {
  const pivot = encounter.participants[pivotId]?.position;
  const current = encounter.participants[fallingId]?.position;
  if (!isValidEncounterPosition(pivot) || !isValidEncounterPosition(current) ||
    !arePositionsAdjacent(pivot, current) ||
    isLineOfEffectBlocked(pivot, current, encounter.lineOfEffectBlockers)) return [];

  const neighbors = [
    current,
    { x: pivot.x + 5, y: pivot.y },
    { x: pivot.x - 5, y: pivot.y },
    { x: pivot.x, y: pivot.y + 5 },
    { x: pivot.x, y: pivot.y - 5 },
  ];
  return neighbors.filter((position, index) =>
    canLandInTrip(encounter, pivot, fallingId, current, position) &&
    neighbors.findIndex((candidate) => sameTripPosition(candidate, position)) === index,
  );
}
