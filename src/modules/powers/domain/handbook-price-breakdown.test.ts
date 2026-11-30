import { describe, expect, it } from "vitest";
import { auditHandbookRankPrice } from "./handbook-price-breakdown";

describe("Handbook rank pricing audit", () => {
  it("combines per-rank extras and flaws before converting to a fractional price; flat adjustments come last", () => {
    const input = { ranks: 6, baseStep: 1, rankAdjustments: [1, -3] };
    expect(auditHandbookRankPrice(6, [input], [2])).toEqual({
      ranks: 6, groups: [{ ranks: 6, points: 2, ranksPerPurchase: 3 }], flatPoints: 2, points: 4,
    });
    expect(auditHandbookRankPrice(6, [{ ...input, rankAdjustments: [-3, 1] }], [2]).points).toBe(4);
  });

  it("prices partial ranks explicitly rather than applying the extra to the whole effect", () => {
    expect(auditHandbookRankPrice(8, [
      { ranks: 4, baseStep: 1, rankAdjustments: [1] },
      { ranks: 4, baseStep: 1, rankAdjustments: [] },
    ], [1]).points).toBe(13);
    expect(() => auditHandbookRankPrice(8, [{ ranks: 4, baseStep: 1, rankAdjustments: [] }], []))
      .toThrow(/cobrem exatamente/);
  });

  it("uses the documented series limit and the minimum point after flat flaws", () => {
    const costlyFlaw = { ranks: 10, baseStep: 1, rankAdjustments: [-7] };
    expect(auditHandbookRankPrice(10, [costlyFlaw], []).groups[0]).toMatchObject({ ranksPerPurchase: 5, points: 2 });
    expect(auditHandbookRankPrice(10, [costlyFlaw], [], 2).points).toBe(5);
    expect(auditHandbookRankPrice(10, [costlyFlaw], [-10]).points).toBe(1);
    expect(() => auditHandbookRankPrice(10, [{ ...costlyFlaw, ranks: 1.5 }], [])).toThrow(/Faixa/);
  });
});
