export interface SlamRankInput {
  /** The rank of the movement actually used during the Charge. */
  movementRank: number;
  /** Normal unarmed damage of this actor, not an arbitrary client value. */
  normalDamageRank: number;
  /** Full movement already achieved before Charge, not the charge leg itself. */
  movedFullSpeedFirst: boolean;
  /** Optional explicit series adjudication, before circumstance bonuses. */
  baseRankLimit?: number;
}

export interface SlamDamageRanks {
  rank: number;
  selfImpactRank: number;
  selected: "movement" | "normal-damage";
  sourceBaseRank: number;
  cappedBaseRank: number;
  circumstanceBonus: 0 | 1 | 2;
}

/** Deluxe Hero's Handbook pp. 250–251; Slingshot at speed 10 and full
 * preceding movement deals rank 11, not 12. */
export function resolveSlamRanks(input: SlamRankInput): SlamDamageRanks {
  const { movementRank, normalDamageRank, baseRankLimit, movedFullSpeedFirst } = input;
  if (![movementRank, normalDamageRank].every((value) => Number.isSafeInteger(value) && value >= -20 && value <= 100) ||
      typeof movedFullSpeedFirst !== "boolean" ||
      (baseRankLimit !== undefined && (!Number.isSafeInteger(baseRankLimit) || baseRankLimit < 0 || baseRankLimit > 100)))
    throw new Error("Graduações inválidas para a colisão da Investida.");

  const cap = (rank: number) => Math.min(rank, baseRankLimit ?? rank);
  const movement = cap(movementRank);
  const normal = cap(normalDamageRank);
  const byMovement = movementRank >= normalDamageRank + 1;
  const selected = byMovement ? "movement" : "normal-damage";
  const cappedBaseRank = byMovement ? movement : normal;
  const circumstanceBonus = ((byMovement ? 0 : 1) + (movedFullSpeedFirst ? 1 : 0)) as 0 | 1 | 2;
  const rank = cappedBaseRank + circumstanceBonus;
  return { rank, selfImpactRank: Math.floor(rank / 2), selected,
    sourceBaseRank: byMovement ? movementRank : normalDamageRank, cappedBaseRank, circumstanceBonus };
}
