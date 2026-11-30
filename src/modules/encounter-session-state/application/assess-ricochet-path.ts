import {
  isLineOfEffectBlocked,
  isValidEncounterPosition,
  type EncounterPosition,
  type EncounterState,
} from "@/modules/encounter-state";

export interface RicochetWaypoint {
  surfaceId: string;
  point: EncounterPosition;
}

export type RicochetPathAssessment =
  | { status: "verified"; distanceFeet: number }
  | { status: "unavailable"; message: string };

function unavailable(message: string): RicochetPathAssessment {
  return { status: "unavailable", message };
}

function cross(a: EncounterPosition, b: EncounterPosition, c: EncounterPosition) {
  return (BigInt(b.x) - BigInt(a.x)) * (BigInt(c.y) - BigInt(a.y)) -
    (BigInt(b.y) - BigInt(a.y)) * (BigInt(c.x) - BigInt(a.x));
}
function samePoint(a: EncounterPosition, b: EncounterPosition) {
  return a.x === b.x && a.y === b.y;
}
function withinSurface(
  start: EncounterPosition,
  end: EncounterPosition,
  point: EncounterPosition,
) {
  return cross(start, end, point) === BigInt(0) &&
    point.x >= Math.min(start.x, end.x) && point.x <= Math.max(start.x, end.x) &&
    point.y >= Math.min(start.y, end.y) && point.y <= Math.max(start.y, end.y) &&
    !samePoint(start, point) && !samePoint(end, point);
}

/**
 * Deluxe p. 196: each rank allows one bounce off a solid surface and one
 * unbroken straight segment between bounces. MidNight uses only solid 2D
 * segments already declared by the GM and an explicit path, never an inferred
 * obstacle, target or surprise bonus. Corners and passage through a surface
 * are outside the verified map model.
 */
export function assessRicochetPath(
  state: Pick<EncounterState, "participants" | "lineOfEffectBlockers" | "directAttackVisibility">,
  actorId: string,
  targetId: string,
  purchasedRank: number,
  waypoints: readonly RicochetWaypoint[],
): RicochetPathAssessment {
  const start = Object.hasOwn(state.participants, actorId) ? state.participants[actorId].position : undefined;
  const target = Object.hasOwn(state.participants, targetId) ? state.participants[targetId].position : undefined;
  if (actorId === targetId || !isValidEncounterPosition(start) || !isValidEncounterPosition(target))
    return unavailable("Posicione o atacante e um único alvo no mapa.");
  if (!Number.isSafeInteger(purchasedRank) || purchasedRank < 1 ||
      !Array.isArray(waypoints) || !waypoints.length || waypoints.length > purchasedRank || waypoints.length > 8)
    return unavailable("O caminho excede os ricochetes disponíveis.");
  const visibility = state.directAttackVisibility?.find((record) =>
    record.attackerId === actorId && record.targetId === targetId &&
    samePoint(start, record.attackerPosition) && samePoint(target, record.targetPosition),
  );
  if (visibility?.concealment === "unknown-location")
    return unavailable("O alvo não está localizado.");
  const walls = state.lineOfEffectBlockers ?? [];
  if (waypoints.some((waypoint) => !waypoint || typeof waypoint.surfaceId !== "string" ||
      !isValidEncounterPosition(waypoint.point)))
    return unavailable("O caminho informado é inválido.");
  const vertices = [start, ...waypoints.map(({ point }) => point), target];
  const usedWalls: string[] = [];
  for (const [index, waypoint] of waypoints.entries()) {
    const [surface, duplicate] = walls.filter(({ id }) => id === waypoint.surfaceId);
    if (!surface || duplicate || !isValidEncounterPosition(surface.start) ||
        !isValidEncounterPosition(surface.end) || !withinSurface(surface.start, surface.end, waypoint.point))
      return unavailable("Escolha um ponto interno de uma superfície sólida registrada.");
    const nextSide = cross(surface.start, surface.end, vertices[index + 2]);
    const previousSide = cross(surface.start, surface.end, vertices[index]);
    const zero = BigInt(0);
    if (previousSide === zero || nextSide === zero || (previousSide < zero) !== (nextSide < zero))
      return unavailable("O trajeto não pode atravessar ou seguir por dentro da superfície.");
    usedWalls.push(surface.id);
  }
  let distanceFeet = 0;
  for (let index = 0; index + 1 < vertices.length; index++) {
    const from = vertices[index], to = vertices[index + 1];
    if (samePoint(from, to) || isLineOfEffectBlocked(from, to, walls.filter(({ id }) =>
      id !== usedWalls[index - 1] && id !== usedWalls[index])))
      return unavailable("O trajeto precisa ter segmentos livres entre os ricochetes.");
    distanceFeet += Math.hypot(to.x - from.x, to.y - from.y);
  }
  return { status: "verified", distanceFeet };
}
