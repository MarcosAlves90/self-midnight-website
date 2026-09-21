import type { EncounterPosition } from "./types";
import { isValidEncounterPosition } from "./area-geometry";

/** Canonical Measurements Table distance values used by Speed ranks 0–7. */
const CANONICAL_SPEED_DISTANCE_FEET = [30, 60, 120, 250, 500, 900, 1800, 2640] as const;

export function getVehicleMovementDistanceFeet(rank: number): number {
  if (!Number.isSafeInteger(rank) || rank < 0) {
    throw new Error("vehicle movement rank must be a non-negative safe integer");
  }

  if (rank < CANONICAL_SPEED_DISTANCE_FEET.length) {
    return CANONICAL_SPEED_DISTANCE_FEET[rank];
  }

  const distance = 5280 * 2 ** (rank - 8);
  if (!Number.isSafeInteger(distance)) {
    throw new Error("vehicle movement distance is outside safe range");
  }
  return distance;
}

export function isWithinVehicleMovementRange(
  from: EncounterPosition,
  to: EncounterPosition,
  rank: number,
): boolean {
  if (!isValidEncounterPosition(from) || !isValidEncounterPosition(to)) {
    throw new Error("vehicle movement positions must contain safe integer x and y");
  }

  const distance = BigInt(getVehicleMovementDistanceFeet(rank));
  const deltaX = BigInt(to.x) - BigInt(from.x);
  const deltaY = BigInt(to.y) - BigInt(from.y);
  return deltaX * deltaX + deltaY * deltaY <= distance * distance;
}
