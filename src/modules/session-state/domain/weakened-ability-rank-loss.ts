/**
 * Intrinsic abilities cost 2 PP per rank. Midnight keeps partial lost PP in
 * the ledger and projects only complete ranks after aggregating all sources.
 * This odd-PP convention is a product decision, not confirmed published RAW.
 * Call only for ability losses, not direct skill/power/defense PP losses.
 */
export function getWeakenedAbilityRankLoss(lostPowerPoints: number): number {
  return Math.floor(lostPowerPoints / 2);
}
