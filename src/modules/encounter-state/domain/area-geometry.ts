import type { EncounterPosition } from "./types";

export const BURST_AREA_RADIUS_FEET = 30;
export const BURST_AREA_DISTANCE_BASE_FEET = BURST_AREA_RADIUS_FEET;
export const RANGED_SHORT_FEET_PER_RANK = 25;

export function isValidEncounterPosition(
  value: unknown,
): value is EncounterPosition {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    Object.keys(candidate).length === 2 &&
    Object.prototype.hasOwnProperty.call(candidate, "x") &&
    Object.prototype.hasOwnProperty.call(candidate, "y") &&
    Number.isSafeInteger(candidate.x) &&
    Number.isSafeInteger(candidate.y)
  );
}

export function getRangedShortRangeFeet(rank: number): number {
  if (!Number.isSafeInteger(rank) || rank < 0) {
    throw new Error("encounter geometry effect rank must be a safe integer");
  }
  const distance = rank * RANGED_SHORT_FEET_PER_RANK;
  if (!Number.isSafeInteger(distance)) {
    throw new Error("encounter geometry ranged distance is outside safe range");
  }
  return distance;
}

export function getBurstAreaDistanceFeet(distanceRank: number): number {
  if (!Number.isSafeInteger(distanceRank) || distanceRank < 0) {
    throw new Error(
      "encounter geometry Area distance rank must be a safe integer",
    );
  }
  const distance = BURST_AREA_DISTANCE_BASE_FEET * 2 ** distanceRank;
  if (!Number.isSafeInteger(distance)) {
    throw new Error("encounter geometry Area distance is outside safe range");
  }
  return distance;
}

export function isWithinDistance(
  from: EncounterPosition,
  to: EncounterPosition,
  distanceFeet: number,
): boolean {
  if (!isValidEncounterPosition(from) || !isValidEncounterPosition(to)) {
    throw new Error(
      "encounter geometry positions must contain safe integer x and y",
    );
  }
  if (!Number.isSafeInteger(distanceFeet) || distanceFeet < 0) {
    throw new Error("encounter geometry distance must be a safe integer");
  }

  const deltaX = from.x - to.x;
  const deltaY = from.y - to.y;
  return deltaX * deltaX + deltaY * deltaY <= distanceFeet * distanceFeet;
}
