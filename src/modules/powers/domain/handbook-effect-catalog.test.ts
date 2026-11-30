import { describe, expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { getHandbookEffect, HANDBOOK_DERIVED_EXAMPLES, HANDBOOK_EFFECTS } from "./handbook-effect-catalog";

describe("Handbook effect classification", () => {
  it("indexes every local base effect exactly once, never adding derived examples as base effects", () => {
    const local = EFFECTS.map(({ id }) => id).sort();
    expect(Object.keys(HANDBOOK_EFFECTS).sort()).toEqual(local);
    expect(new Set(local).size).toBe(local.length);
    expect(Object.keys(HANDBOOK_DERIVED_EXAMPLES).every((key) => !getHandbookEffect(key))).toBe(true);
    expect(getHandbookEffect("__proto__")).toBeUndefined();
  });

  it("checks fixed defaults against the printed table and keeps the variable models distinct", () => {
    for (const effect of EFFECTS) {
      const entry = getHandbookEffect(effect.id)!;
      expect([146, 147]).toContain(entry.page);
      if (entry.price.kind === "fixed-rate") expect(effect.baseCost, entry.heading).toBe(entry.price.pointsPerRank);
      if (entry.price.kind === "option-rate") expect(entry.price.allowedRates).toContain(effect.baseCost);
    }
    expect(getHandbookEffect("caracteristica-aumentada")?.price).toEqual({ kind: "trait-rate" });
    expect(getHandbookEffect("sentido-remoto")?.price).toEqual({ kind: "option-rate", allowedRates: [1, 2, 3, 4, 5] });
  });
});
