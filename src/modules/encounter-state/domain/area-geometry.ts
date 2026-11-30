import type {
  EncounterLineOfEffectBlocker,
  EncounterPosition,
  EncounterShapeableCell,
} from "./types";

export const BURST_AREA_RADIUS_FEET = 30;
export const BURST_AREA_DISTANCE_BASE_FEET = BURST_AREA_RADIUS_FEET;
export const CLOUD_AREA_RADIUS_FEET = 15;
const CONE_AREA_DISTANCE_BASE_FEET = 60;
const CYLINDER_AREA_DISTANCE_BASE_FEET = BURST_AREA_RADIUS_FEET;
export const LINE_AREA_WIDTH_FEET = 6;
export const SHAPEABLE_AREA_VOLUME_CUBIC_FEET = 30;
const LINE_AREA_LENGTH_BASE_FEET = 30;
export const RANGED_SHORT_FEET_PER_RANK = 25;

export function isValidEncounterShapeableCell(
  value: unknown,
): value is EncounterShapeableCell {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    Object.keys(candidate).length === 3 &&
    Object.prototype.hasOwnProperty.call(candidate, "x") &&
    Object.prototype.hasOwnProperty.call(candidate, "y") &&
    Object.prototype.hasOwnProperty.call(candidate, "z") &&
    Number.isSafeInteger(candidate.x) &&
    Number.isSafeInteger(candidate.y) &&
    Number.isSafeInteger(candidate.z)
  );
}

function shapeableCellKey(cell: EncounterShapeableCell): string {
  return `${cell.x}:${cell.y}:${cell.z}`;
}

export function validateShapeableArea(
  origin: EncounterPosition,
  cells: unknown,
): asserts cells is readonly EncounterShapeableCell[] {
  if (!isValidEncounterPosition(origin)) {
    throw new Error("Shapeable area origin must contain safe integer x and y");
  }
  if (!Array.isArray(cells) || cells.length === 0) {
    throw new Error("Shapeable area cells must be a non-empty list");
  }
  if (cells.length > SHAPEABLE_AREA_VOLUME_CUBIC_FEET) {
    throw new Error(
      `Shapeable area cannot exceed ${SHAPEABLE_AREA_VOLUME_CUBIC_FEET} cubic feet`,
    );
  }
  if (cells.some((cell) => !isValidEncounterShapeableCell(cell))) {
    throw new Error(
      "Shapeable area cells must contain only safe integer x, y, and z",
    );
  }

  const normalizedCells = cells as EncounterShapeableCell[];
  const keys = normalizedCells.map(shapeableCellKey);
  if (new Set(keys).size !== keys.length) {
    throw new Error("Shapeable area cells must be unique");
  }

  const anchor = `${origin.x}:${origin.y}:0`;
  if (!keys.includes(anchor)) {
    throw new Error("Shapeable area cells must include the origin anchor");
  }

  const cellKeys = new Set(keys);
  const visited = new Set<string>([anchor]);
  const queue = normalizedCells.filter(
    (cell) => shapeableCellKey(cell) === anchor,
  );
  for (let index = 0; index < queue.length; index += 1) {
    const cell = queue[index]!;
    const neighbors = [
      { x: cell.x + 1, y: cell.y, z: cell.z },
      { x: cell.x - 1, y: cell.y, z: cell.z },
      { x: cell.x, y: cell.y + 1, z: cell.z },
      { x: cell.x, y: cell.y - 1, z: cell.z },
      { x: cell.x, y: cell.y, z: cell.z + 1 },
      { x: cell.x, y: cell.y, z: cell.z - 1 },
    ];
    for (const neighbor of neighbors) {
      const key = shapeableCellKey(neighbor);
      if (cellKeys.has(key) && !visited.has(key)) {
        visited.add(key);
        queue.push(neighbor);
      }
    }
  }
  if (visited.size !== normalizedCells.length) {
    throw new Error("Shapeable area cells must be face-connected");
  }
}

export function isWithinShapeableArea(
  origin: EncounterPosition,
  target: EncounterPosition,
  cells: readonly EncounterShapeableCell[],
): boolean {
  validateShapeableArea(origin, cells);
  if (!isValidEncounterPosition(target)) {
    throw new Error("Shapeable area target must contain safe integer x and y");
  }
  return cells.some(
    (cell) => cell.z === 0 && cell.x === target.x && cell.y === target.y,
  );
}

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

export function isValidEncounterDirection(
  value: unknown,
): value is EncounterPosition {
  return isValidEncounterPosition(value) && (value.x !== 0 || value.y !== 0);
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

export function getConeAreaDistanceFeet(distanceRank: number): number {
  if (!Number.isSafeInteger(distanceRank) || distanceRank < 0) {
    throw new Error(
      "encounter geometry Cone distance rank must be a safe integer",
    );
  }
  const distance = CONE_AREA_DISTANCE_BASE_FEET * 2 ** distanceRank;
  if (!Number.isSafeInteger(distance)) {
    throw new Error("encounter geometry Cone distance is outside safe range");
  }
  return distance;
}

export function getCylinderAreaDistanceFeet(distanceRank: number): number {
  if (!Number.isSafeInteger(distanceRank) || distanceRank < 0) {
    throw new Error(
      "encounter geometry Cylinder distance rank must be a safe integer",
    );
  }
  const distance = CYLINDER_AREA_DISTANCE_BASE_FEET * 2 ** distanceRank;
  if (!Number.isSafeInteger(distance)) {
    throw new Error(
      "encounter geometry Cylinder distance is outside safe range",
    );
  }
  return distance;
}

export function getCloudAreaDistanceRank(areaApplications: number): number {
  if (!Number.isSafeInteger(areaApplications) || areaApplications < 1) {
    throw new Error(
      "encounter geometry Cloud Area applications must be a positive safe integer",
    );
  }
  return areaApplications - 2;
}

export function getCloudAreaDistanceFeet(areaApplications: number): number {
  getCloudAreaDistanceRank(areaApplications);
  const distance = CLOUD_AREA_RADIUS_FEET * 2 ** (areaApplications - 1);
  if (!Number.isSafeInteger(distance)) {
    throw new Error("encounter geometry Cloud distance is outside safe range");
  }
  return distance;
}

export function getLineAreaLengthFeet(distanceRank: number): number {
  if (!Number.isSafeInteger(distanceRank) || distanceRank < 0) {
    throw new Error(
      "encounter geometry Area distance rank must be a safe integer",
    );
  }
  const length = LINE_AREA_LENGTH_BASE_FEET * 2 ** distanceRank;
  if (!Number.isSafeInteger(length)) {
    throw new Error("encounter geometry Line length is outside safe range");
  }
  return length;
}

export function getLineAreaWidthFeet(widthRank: number): number {
  if (!Number.isSafeInteger(widthRank) || widthRank < 0) {
    throw new Error(
      "encounter geometry Line width rank must be a safe integer",
    );
  }
  const width = LINE_AREA_WIDTH_FEET * 2 ** widthRank;
  if (!Number.isSafeInteger(width)) {
    throw new Error("encounter geometry Line width is outside safe range");
  }
  return width;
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

export function isWithinCylinderArea(
  origin: EncounterPosition,
  target: EncounterPosition,
  radiusFeet: number,
): boolean {
  if (!isValidEncounterPosition(origin) || !isValidEncounterPosition(target)) {
    throw new Error(
      "Cylinder area positions must contain safe integer x and y",
    );
  }
  if (!Number.isSafeInteger(radiusFeet) || radiusFeet < 0) {
    throw new Error("Cylinder area radius must be a non-negative safe integer");
  }

  const deltaX = BigInt(target.x) - BigInt(origin.x);
  const deltaY = BigInt(target.y) - BigInt(origin.y);
  const radius = BigInt(radiusFeet);
  return deltaX * deltaX + deltaY * deltaY <= radius * radius;
}

export function isWithinCloudArea(
  origin: EncounterPosition,
  target: EncounterPosition,
  radiusFeet: number,
): boolean {
  if (!isValidEncounterPosition(origin) || !isValidEncounterPosition(target)) {
    throw new Error("Cloud area positions must contain safe integer x and y");
  }
  if (!Number.isSafeInteger(radiusFeet) || radiusFeet < 0) {
    throw new Error("Cloud area radius must be a non-negative safe integer");
  }

  const deltaX = BigInt(target.x) - BigInt(origin.x);
  const deltaY = BigInt(target.y) - BigInt(origin.y);
  const radius = BigInt(radiusFeet);
  return deltaX * deltaX + deltaY * deltaY <= radius * radius;
}

export function isWithinLineArea(
  origin: EncounterPosition,
  direction: EncounterPosition,
  target: EncounterPosition,
  lengthFeet: number,
  widthFeet = LINE_AREA_WIDTH_FEET,
): boolean {
  if (!isValidEncounterPosition(origin) || !isValidEncounterPosition(target)) {
    throw new Error("Line area positions must contain safe integer x and y");
  }
  if (!isValidEncounterDirection(direction)) {
    throw new Error(
      "Line area direction must contain non-zero safe integer x and y",
    );
  }
  if (!Number.isSafeInteger(lengthFeet) || lengthFeet < 0) {
    throw new Error("Line area length must be a non-negative safe integer");
  }
  if (!Number.isSafeInteger(widthFeet) || widthFeet <= 0) {
    throw new Error("Line area width must be a positive safe integer");
  }

  const directionX = BigInt(direction.x);
  const directionY = BigInt(direction.y);
  const relativeX = BigInt(target.x) - BigInt(origin.x);
  const relativeY = BigInt(target.y) - BigInt(origin.y);
  const directionLengthSquared =
    directionX * directionX + directionY * directionY;
  const projection = directionX * relativeX + directionY * relativeY;

  if (projection < BigInt(0)) return false;

  const length = BigInt(lengthFeet);
  if (projection * projection > length * length * directionLengthSquared) {
    return false;
  }

  const crossProduct = directionX * relativeY - directionY * relativeX;
  const absoluteTwiceCrossProduct =
    (crossProduct < BigInt(0) ? -crossProduct : crossProduct) * BigInt(2);
  const width = BigInt(widthFeet);
  return (
    absoluteTwiceCrossProduct * absoluteTwiceCrossProduct <=
    width * width * directionLengthSquared
  );
}

export function isWithinConeArea(
  origin: EncounterPosition,
  direction: EncounterPosition,
  target: EncounterPosition,
  lengthFeet: number,
  widthFeet: number,
): boolean {
  if (!isValidEncounterPosition(origin) || !isValidEncounterPosition(target)) {
    throw new Error("Cone area positions must contain safe integer x and y");
  }
  if (!isValidEncounterDirection(direction)) {
    throw new Error(
      "Cone area direction must contain non-zero safe integer x and y",
    );
  }
  if (!Number.isSafeInteger(lengthFeet) || lengthFeet < 0) {
    throw new Error("Cone area length must be a non-negative safe integer");
  }
  if (!Number.isSafeInteger(widthFeet) || widthFeet <= 0) {
    throw new Error("Cone area width must be a positive safe integer");
  }

  const directionX = BigInt(direction.x);
  const directionY = BigInt(direction.y);
  const relativeX = BigInt(target.x) - BigInt(origin.x);
  const relativeY = BigInt(target.y) - BigInt(origin.y);
  const directionLengthSquared =
    directionX * directionX + directionY * directionY;
  const projection = directionX * relativeX + directionY * relativeY;

  if (projection < BigInt(0)) return false;

  const length = BigInt(lengthFeet);
  if (projection * projection > length * length * directionLengthSquared) {
    return false;
  }

  const crossProduct = directionX * relativeY - directionY * relativeX;
  const absoluteCrossProduct =
    crossProduct < BigInt(0) ? -crossProduct : crossProduct;
  return (
    BigInt(2) * absoluteCrossProduct * length <= BigInt(widthFeet) * projection
  );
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

/** Map confirmation only; a Close power with Reach is not necessarily adjacent. */
export function arePositionsAdjacent(first: unknown, second: unknown): boolean {
  return (
    isValidEncounterPosition(first) &&
    isValidEncounterPosition(second) &&
    isWithinDistance(first, second, 5)
  );
}
