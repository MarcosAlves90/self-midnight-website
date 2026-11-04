export function getDefenseClass(defenseRank: number): number {
  if (!Number.isFinite(defenseRank)) {
    throw new Error("defense rank must be finite");
  }
  return defenseRank + 10;
}
