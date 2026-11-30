import { isValidEncounterPosition } from "./area-geometry";
import type { EncounterPosition } from "./types";

export const CONFIRMED_MOVEMENT_MEDIA = [
  "loose-soil", "packed-earth", "rock", "water", "open-ground", "open-air",
] as const;
export type ConfirmedMovementMedium = (typeof CONFIRMED_MOVEMENT_MEDIA)[number];

export interface ConfirmedMovementZone {
  id: string;
  medium: ConfirmedMovementMedium;
  min: EncounterPosition;
  max: EncounterPosition;
}

export function parseConfirmedMovementZone(input: unknown): ConfirmedMovementZone {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Informe uma região de terreno válida.");
  }
  const candidate = input as Record<string, unknown>;
  const { id, medium, min, max } = candidate;
  if (Object.keys(candidate).length !== 4 ||
    !Object.hasOwn(candidate, "id") || !Object.hasOwn(candidate, "medium") ||
    !Object.hasOwn(candidate, "min") || !Object.hasOwn(candidate, "max") ||
    typeof id !== "string" || id.trim() !== id || !id || id.length > 128 ||
    !CONFIRMED_MOVEMENT_MEDIA.some((allowed) => allowed === medium) ||
    !isValidEncounterPosition(min) || !isValidEncounterPosition(max) ||
    min.x >= max.x || min.y >= max.y) {
    throw new Error("Terreno exige um ID, um meio reconhecido e limites crescentes.");
  }
  return { id, medium: medium as ConfirmedMovementMedium, min: { x: min.x, y: min.y }, max: { x: max.x, y: max.y } };
}

function sharesPoint(a: ConfirmedMovementZone, b: ConfirmedMovementZone): boolean {
  return a.min.x <= b.max.x && b.min.x <= a.max.x &&
    a.min.y <= b.max.y && b.min.y <= a.max.y;
}

export function addConfirmedMovementZone(
  zones: readonly ConfirmedMovementZone[], input: unknown,
): readonly ConfirmedMovementZone[] {
  if (zones.length >= 64) throw new Error("O mapa já tem 64 regiões confirmadas.");
  const zone = parseConfirmedMovementZone(input);
  if (zones.some((existing) => existing.id === zone.id || sharesPoint(existing, zone))) {
    throw new Error("O ID ou os limites do terreno entram em conflito com outra região.");
  }
  return [...zones, zone];
}

function contains(zone: ConfirmedMovementZone, pos: EncounterPosition): boolean {
  return zone.min.x <= pos.x && pos.x <= zone.max.x &&
    zone.min.y <= pos.y && pos.y <= zone.max.y;
}

/** A rectangle is convex. Two endpoints in one confirmed zone prove the whole straight path. */
export function mediumAlongConfirmedPath(
  zones: readonly ConfirmedMovementZone[],
  from: EncounterPosition,
  destination: EncounterPosition,
): ConfirmedMovementMedium | undefined {
  if (!isValidEncounterPosition(from) || !isValidEncounterPosition(destination)) return undefined;
  const candidates = zones.filter((zone) => contains(zone, from) && contains(zone, destination));
  return candidates.length === 1 ? candidates[0].medium : undefined;
}
