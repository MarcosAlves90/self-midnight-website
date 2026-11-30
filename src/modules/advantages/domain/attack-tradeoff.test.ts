import { describe, expect, it } from "vitest";
import {
  maxAttackTradeoff,
  parseAttackTradeoffChoice,
  resolveAttackTradeoff,
} from "./attack-tradeoff";

const profile = { attackBonus: 8, effectRank: 7, dodge: 6, parry: 4 };

describe("accurate, all-out and defensive tradeoffs", () => {
  it("exchanges attack and effect while retaining the advantage and modifier distinction", () => {
    expect(
      resolveAttackTradeoff({ maneuver: "accurate", amount: 2 }, profile),
    ).toEqual({
      attackAdjustment: 2,
      effectRank: 5,
      activeDefenseAdjustment: 0,
    });
    expect(maxAttackTradeoff("accurate", { ...profile, effectRank: 1 })).toBe(
      1,
    );
    expect(maxAttackTradeoff("accurate", { ...profile, attackBonus: 0 })).toBe(
      0,
    );
  });

  it("allows the +5 advantage only for its own maneuver and still respects both defenses", () => {
    const withAdvantage = {
      ...profile,
      advantages: [
        { id: "all-out", advantageId: "ataque_tudo_ou_nada", ranks: 1 },
      ],
    };
    expect(maxAttackTradeoff("accurate", withAdvantage)).toBe(2);
    expect(maxAttackTradeoff("all-out", withAdvantage)).toBe(4);
    expect(
      resolveAttackTradeoff({ maneuver: "all-out", amount: 4 }, withAdvantage),
    ).toEqual({
      attackAdjustment: 4,
      effectRank: 7,
      activeDefenseAdjustment: -4,
    });
    expect(() =>
      resolveAttackTradeoff({ maneuver: "all-out", amount: 5 }, withAdvantage),
    ).toThrow("limite");
  });

  it("does not more than double either active defense and does not reduce attack below zero", () => {
    expect(
      resolveAttackTradeoff(
        { maneuver: "defensive", amount: 1 },
        { ...profile, attackBonus: 1, parry: 1 },
      ),
    ).toEqual({
      attackAdjustment: -1,
      effectRank: 7,
      activeDefenseAdjustment: 1,
    });
    expect(maxAttackTradeoff("defensive", { ...profile, dodge: 0 })).toBe(0);
  });

  it("accepts only a named maneuver and a bounded integer choice, not client-derived numbers", () => {
    for (const value of [
      null,
      { maneuver: "other", amount: 2 },
      { maneuver: "defensive", amount: 0.5 },
      { maneuver: "accurate", amount: 6 },
      { maneuver: "all-out", amount: 2, dodge: 90 },
    ])
      expect(() => parseAttackTradeoffChoice(value)).toThrow();
  });
});
