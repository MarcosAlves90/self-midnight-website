/**
 * Effective M&M size rank used by an encounter participant.
 *
 * The encounter stores the effective rank, not a pixel measurement. A legacy
 * participant without the field is projected as an ordinary human (rank -2).
 * The supported interval mirrors the verified Size Rank table used by this
 * map projection; it is an application boundary, not a new game rule.
 */
export type CharacterSizeRank = number;

export const DEFAULT_CHARACTER_SIZE_RANK: CharacterSizeRank = -2;
export const MIN_SUPPORTED_CHARACTER_SIZE_RANK: CharacterSizeRank = -7;
export const MAX_SUPPORTED_CHARACTER_SIZE_RANK: CharacterSizeRank = 3;

export interface TokenFootprint {
  sizeRank: CharacterSizeRank;
  /** Whole grid cells occupied by the square projection for ranks >= -2. */
  cellsPerSide: number;
  /** Linear visual scale relative to one standard grid cell. */
  scale: number;
}

export function isCharacterSizeRank(
  value: unknown,
): value is CharacterSizeRank {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= MIN_SUPPORTED_CHARACTER_SIZE_RANK &&
    value <= MAX_SUPPORTED_CHARACTER_SIZE_RANK
  );
}

export function getEffectiveCharacterSizeRank(
  sizeRank?: number,
): CharacterSizeRank {
  if (sizeRank === undefined) return DEFAULT_CHARACTER_SIZE_RANK;
  if (!isCharacterSizeRank(sizeRank)) {
    throw new Error(
      `rank de tamanho deve ser um inteiro entre ${MIN_SUPPORTED_CHARACTER_SIZE_RANK} e ${MAX_SUPPORTED_CHARACTER_SIZE_RANK}`,
    );
  }
  return sizeRank;
}

export function getTokenFootprint(sizeRank?: number): TokenFootprint {
  const effectiveSizeRank = getEffectiveCharacterSizeRank(sizeRank);
  const scale = 2 ** (effectiveSizeRank - DEFAULT_CHARACTER_SIZE_RANK);

  return {
    sizeRank: effectiveSizeRank,
    cellsPerSide: Math.max(1, scale),
    scale,
  };
}
