import { describe, expect, it } from "vitest";

import type { AdvantageInstance } from "@/modules/advantages/domain/types";
import type { Power } from "@/modules/powers/domain/types";
import {
  calculatePowerPointBreakdown,
  type CharacterBudgetInput,
} from "./economy";
import { validateCharacterBuild } from "./validation";

const power = {
  id: "power-1",
  name: "Rajada",
  effects: [
    {
      id: "effect-1",
      name: "Dano",
      baseCost: 2,
      description: "",
      category: "ataque",
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
    },
  ],
  rank: 3,
  descriptors: [],
  modifiers: [],
} satisfies Power;

const advantages: AdvantageInstance[] = [
  { id: "adv-1", advantageId: "ataque_corpo_a_corpo", ranks: 2 },
  { id: "adv-2", advantageId: "desconhecida", ranks: 7 },
  {
    id: "adv-3",
    advantageId: "campanha:contato_real",
    extension: "campanha",
    ranks: 5,
  },
];

const input: CharacterBudgetInput = {
  powerLevel: 10,
  extraPoints: 5,
  attributes: [
    { id: "forca", value: 4 },
    { id: "agilidade", value: 2 },
  ],
  defenses: {
    aparar: 2,
    esquiva: 3,
    fortitude: 1,
    resistencia: 0,
    vontade: 2,
  },
  skills: [
    { value: 3, others: 99 },
    { value: 2 },
    { value: 100, isTemplate: true },
  ],
  advantages,
  powers: [power],
};

describe("calculatePowerPointBreakdown", () => {
  it("calcula o orçamento inicial, PL10 e o custo de cada categoria", () => {
    const result = calculatePowerPointBreakdown(input);

    expect(result.initial).toBe(155);
    expect(result.spentByCategory).toEqual({
      attributes: 12,
      defenses: 8,
      skills: 3,
      advantages: 2,
      powers: 6,
    });
    expect(result.totalSpent).toBe(31);
    expect(result.remaining).toBe(124);
  });

  it("calcula 150 PP iniciais para PL10 sem pontos extras", () => {
    const result = calculatePowerPointBreakdown({
      ...input,
      extraPoints: 0,
      attributes: [],
      defenses: {
        aparar: 0,
        esquiva: 0,
        fortitude: 0,
        resistencia: 0,
        vontade: 0,
      },
      skills: [],
      advantages: [],
      powers: [],
    });

    expect(result.initial).toBe(150);
  });

  it("adds GM-awarded points to the same budget and validation balance", () => {
    const awarded = { ...input, awardedPowerPoints: 7 };
    expect(calculatePowerPointBreakdown(awarded).initial).toBe(162);
    const report = validateCharacterBuild(awarded);
    expect(report.budget.initial).toBe(162);
    expect(report.budget.remaining).toBe(131);
  });

  it("NEGATIVE_SKILL_HOUSE_RULE: negative skills do not offset positives nor grant PP credit", () => {
    // -4 and +4 together must cost 2 PP (only positive ranks count: ceil(4/2) = 2),
    // not 0, because negative ranks must not compensate positive ranks.
    const withBoth = calculatePowerPointBreakdown({
      ...input,
      skills: [{ value: -4 }, { value: 4 }],
    });
    expect(withBoth.spentByCategory.skills).toBe(2);

    // Only -4 must cost 0 PP: no credit for negative ranks.
    const onlyNegative = calculatePowerPointBreakdown({
      ...input,
      skills: [{ value: -4 }],
    });
    expect(onlyNegative.spentByCategory.skills).toBe(0);
  });

  it.each([
    [155, 155, 0],
    [155, 156, -1],
    [155, 154, 1],
  ])(
    "representa saldo %s quando inicial=%s e gasto=%s",
    (initial, spent, remaining) => {
      const result = calculatePowerPointBreakdown({
        ...input,
        extraPoints: initial - input.powerLevel * 15,
        attributes: [],
        defenses: {
          aparar: spent,
          esquiva: 0,
          fortitude: 0,
          resistencia: 0,
          vontade: 0,
        },
        skills: [],
        advantages: [],
        powers: [],
      });

      expect(result.initial).toBe(initial);
      expect(result.totalSpent).toBe(spent);
      expect(result.remaining).toBe(remaining);
    },
  );
});
