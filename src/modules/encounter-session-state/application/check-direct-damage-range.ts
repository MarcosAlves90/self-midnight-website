import { isValidEncounterPosition } from "@/modules/encounter-state/domain/area-geometry";

type DirectDamageRangeProfile = {
  range: "close" | "ranged";
  rank: number;
  rangeExtraRanks?: number;
  closeReachFeet?: number;
  diminishedRangeRanks?: number;
};

type DirectDamageRangeEligibility =
  | { eligible: true; attackPenalty: 0 | -2 | -5 }
  | { eligible: false; message: string };

// Handbook pp. 147, 192, 195, 199, 244: physical reach and ranged bands.
// A 5-ft default is the encounter's approximation of ordinary physical
// reach, not a universal melee range in the Handbook. Coordinates are feet.
const DEFAULT_CLOSE_REACH_FEET = 5;
const RANGED_FEET_PER_RANK = [
  [25, 50, 100],
  [10, 25, 50],
  [5, 10, 25],
  [2, 5, 10],
] as const;

export function checkDirectDamageRange(
  actorPosition: unknown,
  targetPosition: unknown,
  profile: DirectDamageRangeProfile,
): DirectDamageRangeEligibility {
  if (!isValidEncounterPosition(actorPosition)) {
    return {
      eligible: false,
      message: "Posicione o atacante no mapa para verificar o alcance.",
    };
  }
  if (!isValidEncounterPosition(targetPosition)) {
    return {
      eligible: false,
      message: "Posicione o alvo no mapa para verificar o alcance.",
    };
  }

  // Compare squared distances so an exactly-on-boundary integer diagonal
  // cannot be rounded outside by a square root.
  const separationSquared =
    (targetPosition.x - actorPosition.x) ** 2 +
    (targetPosition.y - actorPosition.y) ** 2;
  return assessAttackDistanceSquared(separationSquared, profile);
}

export function checkRangedPathDistance(
  distanceFeet: number,
  profile: DirectDamageRangeProfile,
): DirectDamageRangeEligibility {
  if (!Number.isFinite(distanceFeet) || distanceFeet <= 0 || profile.range !== "ranged")
    return { eligible: false, message: "Ricochete de Dano exige uma trajetória à distância válida." };
  return assessAttackDistanceSquared(distanceFeet ** 2, profile);
}

function assessAttackDistanceSquared(
  separationSquared: number,
  profile: DirectDamageRangeProfile,
): DirectDamageRangeEligibility {
  const extraRanks = profile.rangeExtraRanks ?? 0;
  const isClose = profile.range === "close";
  const bands = RANGED_FEET_PER_RANK[profile.diminishedRangeRanks ?? 0];
  if (!isClose && bands === undefined) {
    return {
      eligible: false,
      message: "Alcance Diminuído aceita até três graduações.",
    };
  }
  const [short, medium, long] = bands ?? RANGED_FEET_PER_RANK[0];
  const adjustedRank = profile.rank * 2 ** extraRanks;
  const maxFeet = isClose
    ? Math.max(DEFAULT_CLOSE_REACH_FEET * (1 + extraRanks), profile.closeReachFeet ?? 0)
    : adjustedRank * long;
  if (!Number.isFinite(maxFeet) || maxFeet < 0 || separationSquared > maxFeet ** 2) {
    return {
      eligible: false,
      message: `Alvo fora de alcance (máximo: ${maxFeet} pés).`,
    };
  }
  if (isClose || separationSquared <= (adjustedRank * short) ** 2) {
    return { eligible: true, attackPenalty: 0 };
  }
  return {
    eligible: true,
    attackPenalty: separationSquared <= (adjustedRank * medium) ** 2 ? -2 : -5,
  };
}
