/**
 * Deluxe Handbook, Applying / Fractional / Partial Modifiers (pp. 187–188).
 * This auditor does not replace the builder's saved purchase price.
 */
export type RankCostGroup = {
  ranks: number;
  /** Whole-number cost ladder: 1 => 1:1, 0 => 1:2, -1 => 1:3. */
  baseStep: number;
  rankAdjustments: readonly number[];
};

export interface HandbookPriceBreakdown {
  ranks: number;
  groups: readonly { ranks: number; points: number; ranksPerPurchase: number }[];
  flatPoints: number;
  points: number;
}

function isInRange(value: number, minimum: number, maximum: number): boolean {
  return Number.isSafeInteger(value) && value >= minimum && value <= maximum;
}

/**
 * Every group must represent a disjoint, verified rank band. Don't infer
 * partial overlap from two unlabeled ranks in a legacy sheet.
 */
export function auditHandbookRankPrice(
  effectRanks: number,
  groups: readonly RankCostGroup[],
  flatAdjustments: readonly number[],
  ranksPerPointLimit = 5,
): HandbookPriceBreakdown {
  if (!isInRange(effectRanks, 1, 10000) || !groups.length ||
    !isInRange(ranksPerPointLimit, 1, 100) || groups.length > effectRanks ||
    !flatAdjustments.every((amount) => isInRange(amount, -10000, 10000))) {
    throw new Error("Dados de custo em graduações inválidos.");
  }
  const priced = groups.map((item) => {
    if (!isInRange(item.ranks, 1, effectRanks) || !isInRange(item.baseStep, -99, 100) ||
      item.rankAdjustments.length > 100 ||
      !item.rankAdjustments.every((value) => isInRange(value, -99, 100))) {
      throw new Error("Faixa do efeito sem graduação ou custo válido.");
    }
    const step = item.rankAdjustments.reduce((total, value) => total + value, item.baseStep);
    const ranksPerPurchase = Math.min(ranksPerPointLimit, Math.max(1, 2 - step));
    if (groups.length > 1 && step < 1 && item.ranks % ranksPerPurchase !== 0) {
      throw new Error("Faixa fracionária parcial exige uma convenção de arredondamento da mesa.");
    }
    return {
      ranks: item.ranks,
      points: step >= 1 ? item.ranks * step : Math.ceil(item.ranks / ranksPerPurchase),
      ranksPerPurchase,
    };
  });
  if (priced.reduce((sum, row) => sum + row.ranks, 0) !== effectRanks) {
    throw new Error("As faixas não cobrem exatamente as graduações do efeito.");
  }
  const flatPoints = flatAdjustments.reduce((sum, value) => sum + value, 0);
  const points = Math.max(1, priced.reduce((sum, row) => sum + row.points, flatPoints));
  if (!Number.isSafeInteger(points)) throw new Error("Custo fora do intervalo seguro.");
  return { ranks: effectRanks, groups: priced, flatPoints, points };
}
