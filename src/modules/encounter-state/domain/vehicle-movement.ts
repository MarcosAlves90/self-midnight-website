import type { EncounterPosition, VehicleManeuverId } from "./types";
import { isValidEncounterPosition } from "./area-geometry";

/** Canonical Measurements Table distance values used by Speed ranks 0–7. */
const CANONICAL_SPEED_DISTANCE_FEET = [
  30, 60, 120, 250, 500, 900, 1800, 2640,
] as const;

/**
 * Vehicle Difficulties from the Deluxe Hero's Handbook, p. 130.
 * The destination still uses the selected vehicle Speed; this catalog only
 * supplies the Vehicles check difficulty for a dramatic maneuver.
 */
export const VEHICLE_MANEUVER_DEFINITIONS = [
  {
    id: "easy-turn",
    label: "Curva em baixa velocidade",
    difficultyClass: 5,
    canonicalDescription: "curva fácil em baixa velocidade",
  },
  {
    id: "sudden-reverse-or-dodge",
    label: "Ré súbita ou desviar obstáculos",
    difficultyClass: 10,
    canonicalDescription: "ré súbita ou desviar obstáculos",
  },
  {
    id: "tight-turn",
    label: "Curva fechada",
    difficultyClass: 15,
    canonicalDescription: "curva difícil e fechada",
  },
  {
    id: "bootlegger-reverse-loop-barrel-roll",
    label: "Ré bootlegger, loop ou barrel roll",
    difficultyClass: 20,
    canonicalDescription: "ré bootlegger, loop ou barrel roll",
  },
  {
    id: "high-speed-jump-or-obstacles",
    label: "Alta velocidade, salto ou obstáculos aéreos",
    difficultyClass: 25,
    canonicalDescription:
      "manobra em alta velocidade, salto ou voo entre obstáculos",
  },
] as const satisfies readonly {
  id: VehicleManeuverId;
  label: string;
  difficultyClass: number;
  canonicalDescription: string;
}[];

export type VehicleManeuverDefinition =
  (typeof VEHICLE_MANEUVER_DEFINITIONS)[number];

export function isVehicleManeuverId(
  value: unknown,
): value is VehicleManeuverId {
  return VEHICLE_MANEUVER_DEFINITIONS.some(
    (definition) => definition.id === value,
  );
}

export function getVehicleManeuverDefinition(
  maneuverId: unknown,
): VehicleManeuverDefinition {
  const definition = VEHICLE_MANEUVER_DEFINITIONS.find(
    (candidate) => candidate.id === maneuverId,
  );
  if (definition === undefined) {
    throw new Error("vehicle maneuver id is invalid");
  }
  return definition;
}

export function getVehicleMovementDistanceFeet(rank: number): number {
  if (!Number.isSafeInteger(rank) || rank < 0) {
    throw new Error(
      "vehicle movement rank must be a non-negative safe integer",
    );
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
    throw new Error(
      "vehicle movement positions must contain safe integer x and y",
    );
  }

  const distance = BigInt(getVehicleMovementDistanceFeet(rank));
  const deltaX = BigInt(to.x) - BigInt(from.x);
  const deltaY = BigInt(to.y) - BigInt(from.y);
  return deltaX * deltaX + deltaY * deltaY <= distance * distance;
}
