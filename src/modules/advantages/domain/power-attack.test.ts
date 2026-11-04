import { describe, expect, it } from "vitest";
import {
  hasPowerAttackAdvantage,
  resolvePowerAttackTradeoff,
} from "../index";

const powerAttack = {
  id: "advantage-power-attack",
  advantageId: "ataque_poderoso",
  ranks: 1,
};

describe("Power Attack tradeoff", () => {
  it("limits the basic maneuver to two and exchanges the same amount", () => {
    expect(
      resolvePowerAttackTradeoff({
        attackBonus: 8,
        effectRank: 4,
        hasPowerAttack: false,
        selectedPenalty: 2,
      }),
    ).toEqual({
      maximumPenalty: 2,
      attackPenalty: 2,
      effectRank: 6,
    });
  });

  it("lets the owned advantage extend the tradeoff to five", () => {
    expect(hasPowerAttackAdvantage([powerAttack])).toBe(true);
    expect(
      resolvePowerAttackTradeoff({
        attackBonus: 8,
        effectRank: 5,
        hasPowerAttack: true,
        selectedPenalty: 5,
      }),
    ).toEqual({
      maximumPenalty: 5,
      attackPenalty: 5,
      effectRank: 10,
    });
  });

  it("caps the tradeoff by both available attack bonus and the doubled effect rank", () => {
    expect(
      resolvePowerAttackTradeoff({
        attackBonus: 1,
        effectRank: 5,
        hasPowerAttack: true,
        selectedPenalty: 1,
      }).maximumPenalty,
    ).toBe(1);
    expect(
      resolvePowerAttackTradeoff({
        attackBonus: 9,
        effectRank: 2,
        hasPowerAttack: true,
        selectedPenalty: 2,
      }),
    ).toEqual({
      maximumPenalty: 2,
      attackPenalty: 2,
      effectRank: 4,
    });
  });

  it.each([-1, 1.5, 3])("rejects an illegal basic tradeoff %s", (penalty) => {
    expect(() =>
      resolvePowerAttackTradeoff({
        attackBonus: 8,
        effectRank: 5,
        hasPowerAttack: false,
        selectedPenalty: penalty,
      }),
    ).toThrow(/Power Attack tradeoff/i);
  });

  it("treats an absent advantage as unavailable and rejects malformed ranks", () => {
    expect(hasPowerAttackAdvantage(undefined)).toBe(false);
    expect(() =>
      hasPowerAttackAdvantage([
        { ...powerAttack, ranks: 2 },
      ]),
    ).toThrow(/Power Attack advantage/i);
  });
});
