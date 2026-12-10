import { getTokenFootprint } from "./character-size";
import { isValidEncounterPosition } from "./area-geometry";
import type { EncounterPosition, EncounterState } from "./types";
import { getSessionPersonalSizeProjection } from "@/modules/power-uses/domain/personal-size-session";

type PlacementScene = {
  state: EncounterState;
  session?: Parameters<typeof getSessionPersonalSizeProjection>[0];
};

function extent(sizeRank?: number) {
  return Math.max(1, Math.ceil(getTokenFootprint(sizeRank).cellsPerSide)) * 5;
}

/** A line crossing the interior blocks placement; touching a cell edge does not. */
function crossesFootprint(start: EncounterPosition, end: EncounterPosition, origin: EncounterPosition, width: number) {
  let lower = 0;
  let upper = 1;
  for (const axis of ["x", "y"] as const) {
    const delta = end[axis] - start[axis];
    const displacement = start[axis] - origin[axis];
    if (delta === 0) {
      if (displacement <= 0 || displacement >= width) return false;
    } else {
      const first = -displacement / delta;
      const last = (width - displacement) / delta;
      lower = Math.max(lower, Math.min(first, last));
      upper = Math.min(upper, Math.max(first, last));
      if (lower >= upper) return false;
    }
  }
  return true;
}

export function getTabletopPlacementError(
  scene: PlacementScene, position: EncounterPosition, participantId: string, initialSizeRank?: number,
): string | undefined {
  const participants = scene.state.participants;
  const sizeOf = (id: string, fallback?: number) =>
    getSessionPersonalSizeProjection(scene.session, id)?.sizeRank ?? fallback;
  const size = extent(sizeOf(participantId, participants[participantId]?.sizeRank ?? initialSizeRank));
  if (!isValidEncounterPosition(position) || position.x % 5 || position.y % 5 ||
      !isValidEncounterPosition({ x: position.x + size, y: position.y + size }))
    return "Posição fora da grade.";
  const overlaps = (other: EncounterPosition, width: number) =>
    position.x < other.x + width && other.x < position.x + size &&
    position.y < other.y + width && other.y < position.y + size;
  for (const piece of Object.values(participants)) {
    if (piece.id !== participantId && piece.position && overlaps(piece.position, extent(sizeOf(piece.id, piece.sizeRank))))
      return "Esta posição está ocupada.";
    if (piece.vehicleControlMode === "remote" && piece.vehiclePosition && overlaps(piece.vehiclePosition, 5))
      return "Esta posição está ocupada.";
  }
  if (scene.state.lineOfEffectBlockers?.some(({ start, end }) => crossesFootprint(start, end, position, size)))
    return "Uma barreira bloqueia esta posição.";
}
