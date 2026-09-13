import type { EncounterLineOfEffectBlocker, EncounterPosition } from "./types";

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

export function validateLineOfEffectBlocker(
  value: unknown,
): asserts value is EncounterLineOfEffectBlocker {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("line-of-effect blocker must be an object");
  }
  const candidate = value as Record<string, unknown>;
  const allowedFields = new Set(["id", "start", "end"]);
  const fields = Object.keys(candidate);
  if (
    fields.length !== allowedFields.size ||
    fields.some((field) => !allowedFields.has(field))
  ) {
    throw new Error("line-of-effect blocker contains unsupported fields");
  }
  if (typeof candidate.id !== "string" || candidate.id.trim() === "") {
    throw new Error("line-of-effect blocker id must be a non-empty string");
  }
  if (!isValidEncounterPosition(candidate.start)) {
    throw new Error("line-of-effect blocker start must be a valid position");
  }
  if (!isValidEncounterPosition(candidate.end)) {
    throw new Error("line-of-effect blocker end must be a valid position");
  }
  if (
    candidate.start.x === candidate.end.x &&
    candidate.start.y === candidate.end.y
  ) {
    throw new Error("line-of-effect blocker segment must not be degenerate");
  }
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

function orientation(
  first: EncounterPosition,
  second: EncounterPosition,
  third: EncounterPosition,
): bigint {
  const secondX = BigInt(second.x) - BigInt(first.x);
  const secondY = BigInt(second.y) - BigInt(first.y);
  const thirdX = BigInt(third.x) - BigInt(first.x);
  const thirdY = BigInt(third.y) - BigInt(first.y);
  return secondX * thirdY - secondY * thirdX;
}

function isPointOnSegment(
  point: EncounterPosition,
  first: EncounterPosition,
  second: EncounterPosition,
): boolean {
  return (
    Math.min(first.x, second.x) <= point.x &&
    point.x <= Math.max(first.x, second.x) &&
    Math.min(first.y, second.y) <= point.y &&
    point.y <= Math.max(first.y, second.y)
  );
}

function doSegmentsIntersect(
  firstStart: EncounterPosition,
  firstEnd: EncounterPosition,
  secondStart: EncounterPosition,
  secondEnd: EncounterPosition,
): boolean {
  const first = orientation(firstStart, firstEnd, secondStart);
  const second = orientation(firstStart, firstEnd, secondEnd);
  const third = orientation(secondStart, secondEnd, firstStart);
  const fourth = orientation(secondStart, secondEnd, firstEnd);
  const zero = BigInt(0);

  if (first === zero && isPointOnSegment(secondStart, firstStart, firstEnd)) {
    return true;
  }
  if (second === zero && isPointOnSegment(secondEnd, firstStart, firstEnd)) {
    return true;
  }
  if (third === zero && isPointOnSegment(firstStart, secondStart, secondEnd)) {
    return true;
  }
  if (fourth === zero && isPointOnSegment(firstEnd, secondStart, secondEnd)) {
    return true;
  }

  const firstOpposesSecond =
    (first > zero && second < zero) || (first < zero && second > zero);
  const thirdOpposesFourth =
    (third > zero && fourth < zero) || (third < zero && fourth > zero);
  return firstOpposesSecond && thirdOpposesFourth;
}

export function isLineOfEffectBlocked(
  from: EncounterPosition,
  to: EncounterPosition,
  lineOfEffectBlockers: readonly EncounterLineOfEffectBlocker[] = [],
): boolean {
  if (!isValidEncounterPosition(from) || !isValidEncounterPosition(to)) {
    throw new Error(
      "line-of-effect positions must contain safe integer x and y",
    );
  }
  if (!Array.isArray(lineOfEffectBlockers)) {
    throw new Error("line-of-effect blockers must be a list");
  }

  return lineOfEffectBlockers.some((blocker) => {
    validateLineOfEffectBlocker(blocker);
    return doSegmentsIntersect(from, to, blocker.start, blocker.end);
  });
}
