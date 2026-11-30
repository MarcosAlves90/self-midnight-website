import { isValidEncounterPosition } from "@/modules/encounter-state";
import type { RicochetWaypoint } from "./assess-ricochet-path";

export interface RicochetSelection {
  expectedVersion: number;
  waypoints: readonly RicochetWaypoint[];
}

export function parseRicochetSelection(value: unknown): RicochetSelection {
  const invalid = () => new Error("Trajetória de ricochete inválida.");
  if (!value || typeof value !== "object" || Array.isArray(value)) throw invalid();
  const choice = value as Record<string, unknown>;
  if (Object.keys(choice).length !== 2 || !Object.hasOwn(choice, "expectedVersion") ||
      !Object.hasOwn(choice, "waypoints") || typeof choice.expectedVersion !== "number" ||
      !Number.isSafeInteger(choice.expectedVersion) || choice.expectedVersion < 1 ||
      !Array.isArray(choice.waypoints) || !choice.waypoints.length || choice.waypoints.length > 8)
    throw invalid();
  const waypoints = choice.waypoints.map((value: unknown): RicochetWaypoint => {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw invalid();
    const row = value as Record<string, unknown>;
    if (Object.keys(row).length !== 2 || !Object.hasOwn(row, "surfaceId") ||
        !Object.hasOwn(row, "point") || typeof row.surfaceId !== "string" ||
        row.surfaceId.trim() !== row.surfaceId || !row.surfaceId || row.surfaceId.length > 200 ||
        !isValidEncounterPosition(row.point)) throw invalid();
    return { surfaceId: row.surfaceId, point: { x: row.point.x, y: row.point.y } };
  });
  return { expectedVersion: choice.expectedVersion, waypoints };
}
