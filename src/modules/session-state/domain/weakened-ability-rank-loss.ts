/**
 * Project the remaining intrinsic ability rank down after PP losses aggregate.
 * For integer base ranks, this is equivalent to losing ceil(totalPP / 2)
 * whole ranks; the raw PP ledger preserves any odd remainder for recovery.
 * The odd-PP convention is a Midnight product decision, not confirmed RAW.
 * Do not use for direct skill, power, or defense PP losses.
 */
export function getWeakenedAbilityRankLoss(lostPowerPoints: number): number {
  return Math.ceil(lostPowerPoints / 2);
}
