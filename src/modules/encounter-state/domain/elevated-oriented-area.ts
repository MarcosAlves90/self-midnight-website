import {
  isValidEncounterDirection,
  isValidEncounterShapeableCell,
  LINE_AREA_WIDTH_FEET,
  SHAPEABLE_AREA_VOLUME_CUBIC_FEET,
  validateShapeableArea,
} from "./area-geometry";
import type { EncounterPosition, EncounterShapeableCell } from "./types";

interface OrientedAreaVolume {
  origin: EncounterShapeableCell;
  /** Heading in the map plane. Legacy planar geometry is a separate path. */
  direction: EncounterPosition;
  target: EncounterShapeableCell;
  lengthFeet: number;
  widthFeet: number;
}

function geometry({
  origin,
  direction,
  target,
  lengthFeet,
  widthFeet,
}: OrientedAreaVolume) {
  if (
    !isValidEncounterShapeableCell(origin) ||
    !isValidEncounterShapeableCell(target) ||
    !isValidEncounterDirection(direction) ||
    !Number.isSafeInteger(lengthFeet) ||
    lengthFeet <= 0 ||
    !Number.isSafeInteger(widthFeet) ||
    widthFeet <= 0
  )
    throw new Error(
      "Confirme direção, dimensões e posições tridimensionais inteiras.",
    );
  const dx = BigInt(direction.x);
  const dy = BigInt(direction.y);
  const x = BigInt(target.x) - BigInt(origin.x);
  const y = BigInt(target.y) - BigInt(origin.y);
  const z = BigInt(target.z) - BigInt(origin.z);
  const heading2 = dx * dx + dy * dy;
  const projection = dx * x + dy * y;
  const cross = dx * y - dy * x;
  const length = BigInt(lengthFeet);
  return {
    axial:
      projection >= BigInt(0) &&
      projection * projection <= length * length * heading2,
    radial2: cross * cross + z * z * heading2,
    z,
    heading2,
    projection,
    length,
    width: BigInt(widthFeet),
  };
}

/** Handbook p. 191: cone length/width/height; an equal-sided level cone uses the upper half.
 *  The horizontal map heading and point targets are explicit product projections. */
export function isWithinConfirmedElevatedCone(
  definition: OrientedAreaVolume & { groundSurface: boolean },
): boolean {
  const { axial, radial2, z, projection, length, width } = geometry(definition);
  if (!axial || (definition.groundSurface && z < BigInt(0))) return false;
  return (
    BigInt(4) * radial2 * length * length <=
    width * width * projection * projection
  );
}

/** Product projection for an opted-in elevated Line: the bought width is its cross-section diameter.
 *  Handbook p. 191 defines length and width separately, not an automatic vertical section. */
export function isWithinConfirmedElevatedLine(
  definition: Omit<OrientedAreaVolume, "widthFeet"> & { widthFeet?: number },
): boolean {
  const { axial, radial2, heading2, width } = geometry({
    ...definition,
    widthFeet: definition.widthFeet ?? LINE_AREA_WIDTH_FEET,
  });
  return axial && BigInt(4) * radial2 <= width * width * heading2;
}

const key = ({ x, y, z }: EncounterShapeableCell) => `${x}:${y}:${z}`;

export function normalizeConfirmedShapeableVolume(
  origin: EncounterShapeableCell,
  volumeCells: unknown,
): readonly EncounterShapeableCell[] {
  if (
    !isValidEncounterShapeableCell(origin) ||
    !Array.isArray(volumeCells) ||
    volumeCells.length > SHAPEABLE_AREA_VOLUME_CUBIC_FEET ||
    volumeCells.some((cell) => !isValidEncounterShapeableCell(cell))
  ) {
    throw new Error("Confirme células tridimensionais inteiras para o volume.");
  }
  const shifted = volumeCells.map((cell: EncounterShapeableCell) => ({
    x: cell.x,
    y: cell.y,
    z: cell.z - origin.z,
  }));
  validateShapeableArea({ x: origin.x, y: origin.y }, shifted);
  return volumeCells.map((cell: EncounterShapeableCell) => ({ ...cell }));
}

export function normalizeConfirmedShapeableOccupancy(
  occupiedCells: unknown,
): readonly EncounterShapeableCell[] {
  if (
    !Array.isArray(occupiedCells) ||
    occupiedCells.length === 0 ||
    occupiedCells.length > 512 ||
    occupiedCells.some((cell) => !isValidEncounterShapeableCell(cell))
  ) {
    throw new Error(
      "Confirme entre 1 e 512 células inteiras ocupadas pelo alvo.",
    );
  }
  const occupied = occupiedCells.map((cell: EncounterShapeableCell) => ({
    ...cell,
  }));
  if (new Set(occupied.map(key)).size !== occupied.length)
    throw new Error("A ocupação do alvo tem células repetidas.");
  return occupied;
}

/** Handbook p. 191: the base Shapeable area is contiguous 30 ft³; an average-sized
 *  target needs 4 ft³. Occupied cells are confirmed, never inferred from legacy X/Y. */
export function hasConfirmedShapeableCoverage(input: {
  origin: EncounterShapeableCell;
  volumeCells: readonly EncounterShapeableCell[];
  occupiedCells: readonly EncounterShapeableCell[];
  minimumCubicFeet: number;
}): boolean {
  const { origin, volumeCells, occupiedCells, minimumCubicFeet } = input;
  if (
    !Number.isSafeInteger(minimumCubicFeet) ||
    minimumCubicFeet < 1 ||
    minimumCubicFeet > 512
  ) {
    throw new Error("Confirme o volume mínimo aplicável ao alvo.");
  }
  const placed = new Set(
    normalizeConfirmedShapeableVolume(origin, volumeCells).map(key),
  );
  const occupied = normalizeConfirmedShapeableOccupancy(occupiedCells);
  let overlap = 0;
  for (const cell of occupied)
    if (placed.has(key(cell)) && ++overlap >= minimumCubicFeet) return true;
  return false;
}
