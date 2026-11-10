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

  describe("PRECISION_OVERFLOW", () => {
    it("attributes [MAX_SAFE_INTEGER, 2] deve rejeitar com erro de precisão/overflow", () => {
      expect(() =>
        calculatePowerPointBreakdown({
          ...input,
          attributes: [
            { id: "forca", value: Number.MAX_SAFE_INTEGER },
            { id: "agilidade", value: 2 },
          ],
        }),
      ).toThrow(/precis|segur|safe|overflow/i);
    });

    it("soma de skills positivas MAX_SAFE_INTEGER + 2 antes de dividir deve rejeitar", () => {
      expect(() =>
        calculatePowerPointBreakdown({
          ...input,
          skills: [{ value: Number.MAX_SAFE_INTEGER }, { value: 2 }],
        }),
      ).toThrow(/precis|segur|safe|overflow/i);
    });

    it("acumulador que estoura e depois cancela deve rejeitar devido ao estouro intermediário", () => {
      const val = Math.floor(Number.MAX_SAFE_INTEGER / 2);
      expect(() =>
        calculatePowerPointBreakdown({
          ...input,
          attributes: [
            { id: "forca", value: val },
            { id: "agilidade", value: 2 },
            { id: "presenca", value: -2 },
          ],
        }),
      ).toThrow(/precis|segur|safe|overflow/i);
    });

    it("skill 0.25 + MAX_SAFE_INTEGER deve rejeitar com erro de precisão/overflow", () => {
      // Matemático: ceil((9007199254740991 + 0.25)/2) = ceil(4503599627370495.625) = 4503599627370496
      // JS: 9007199254740991 + 0.25 = 9007199254740991 (perda de fração), NÃO 9007199254740992
      expect(() =>
        calculatePowerPointBreakdown({
          ...input,
          skills: [{ value: 0.25 }, { value: Number.MAX_SAFE_INTEGER }],
        }),
      ).toThrow(/precis|overflow|safe/i);
    });

    it("skills [4503599627370496, 0.75] soma exata 4503599627370496.75 arredonda para 4503599627370497 — ambos operandos e resultado dentro de safe limit, não ocorre absorção total — deve rejeitar com erro de precisão/overflow", () => {
      // 4503599627370496 = 2^52, gap = 1.0. 4503599627370496 + 0.75 = 4503599627370497 em JS (arredonda para cima)
      // Matemático: 4503599627370496.75 → ceil(4503599627370496.75 / 2) = ceil(2251799813685248.375) = 2251799813685249
      // JS calcula (4503599627370497) / 2 = 2251799813685248.5 → ceil = 2251799813685249
      // Ambos operandos individuais são permitidos (sem limite PL), mas a soma perde precisão (0.75 não é preservado)
      expect(() =>
        calculatePowerPointBreakdown({
          ...input,
          skills: [{ value: 4503599627370496 }, { value: 0.75 }],
        }),
      ).toThrow(/precis|overflow|safe/i);
    });

    it("skill com fração comum 0.5 deve ser preservada sem erro", () => {
      // ceil((0.5 + 1) / 2) = ceil(0.75) = 1 — fração preservada corretamente
      const result = calculatePowerPointBreakdown({
        ...input,
        skills: [{ value: 0.5 }, { value: 1 }],
      });
      expect(result.spentByCategory.skills).toBe(1);
    });

    it("skills 2**50 + 0.3 deve rejeitar com erro de precisão/overflow", () => {
      expect(() =>
        calculatePowerPointBreakdown({
          ...input,
          skills: [{ value: 2 ** 50 }, { value: 0.3 }],
        }),
      ).toThrow(/precis|overflow|safe/i);
    });

    it("skills 2**50 + 0.25 deve ser aceita (exata em binário; mesmo resultado que 0.3 pelo gap de precisão)", () => {
      // 0.25 = 1/4 é representação exata em binário, mas em 2**50 o gap ULP = 0.25,
      // então 2**50 + 0.25 também resulta no mesmo valor arredondado.
      const result = calculatePowerPointBreakdown({
        ...input,
        skills: [{ value: 2 ** 50 }, { value: 0.25 }],
      });
      expect(result.spentByCategory.skills).toBe(562949953421313);
    });

    it("skills 0.1 + 0.2 devem continuar aceitas", () => {
      // Classic float case (0.1 + 0.2 === 0.30000000000000004), mas pequena o suficiente
      // para não estourar safe limit nem perder precisão crítica.
      const result = calculatePowerPointBreakdown({
        ...input,
        skills: [{ value: 0.1 }, { value: 0.2 }],
      });
      expect(result.spentByCategory.skills).toBe(1);
    });

    it("skills 0.5 + 0.5 devem ser aceitas", () => {
      // Soma exata em binário: 0.5 + 0.5 = 1.0.
      const result = calculatePowerPointBreakdown({
        ...input,
        skills: [{ value: 0.5 }, { value: 0.5 }],
      });
      expect(result.spentByCategory.skills).toBe(1);
    });

    it("Number.MIN_VALUE skill deve lançar erro de precisão/underflow ou produzir custo matematicamente correto (1)", () => {
      // Number.MIN_VALUE = 5e-324. Matemático: ceil(5e-324 / 2) = ceil(2.5e-324) = 1.
      // Implementação atual pode silenciosamente underflow para 0 ao dividir por 2.
      let result: ReturnType<typeof calculatePowerPointBreakdown> | undefined;
      let error: Error | undefined;
      try {
        result = calculatePowerPointBreakdown({
          ...input,
          skills: [{ value: Number.MIN_VALUE }],
        });
      } catch (e) {
        error = e as Error;
      }
      if (error) {
        expect(error.message).toMatch(/precis|overflow|safe|underflow/i);
      } else {
        expect(result!.spentByCategory.skills).toBe(1);
      }
    });

    it("REGRESSION: skills [0.1, 0.2, 0.3] devem ser aceitas e resultar spentByCategory.skills=1", () => {
      // Frações legadas válidas: 0.1 + 0.2 + 0.3 = 0.6000000000000001 (float error)
      // ceil(0.6000000000000001 / 2) = ceil(0.30000000000000004) = 1
      // Implementação atual falha no 2º passo interpretando 0.30000000000000004 como 17 casas significativas
      const result = calculatePowerPointBreakdown({
        ...input,
        skills: [{ value: 0.1 }, { value: 0.2 }, { value: 0.3 }],
      });
      expect(result.spentByCategory.skills).toBe(1);
    });
  });

  describe("SKILL_FRACTIONAL_RANKS: 1 PP por 2 ranks, distribuíveis", () => {
    it("20 skills com 0.1 somam exatamente 2 ranks decimais e custam 1 PP inteiro, não 2", () => {
      const result = calculatePowerPointBreakdown({
        ...input,
        skills: Array.from({ length: 20 }, () => ({ value: 0.1 })),
      });
      expect(result.spentByCategory.skills).toBe(1);
    });

    it("1 + 1 ranks em duas skills custam 1 PP", () => {
      const result = calculatePowerPointBreakdown({
        ...input,
        skills: [{ value: 1 }, { value: 1 }],
      });
      expect(result.spentByCategory.skills).toBe(1);
    });

    it("3 ranks custam 2 PP (ceil existente como convenção do produto)", () => {
      const result = calculatePowerPointBreakdown({
        ...input,
        skills: [{ value: 3 }],
      });
      expect(result.spentByCategory.skills).toBe(2);
    });

    it.each([
      [0, 0],
      [2, 1],
      [4, 2],
    ])("ranks %s esperam %s PP", (ranks, pp) => {
      const result = calculatePowerPointBreakdown({
        ...input,
        skills: [{ value: ranks }],
      });
      expect(result.spentByCategory.skills).toBe(pp);
    });

    it("negativas continuam sem crédito", () => {
      const result = calculatePowerPointBreakdown({
        ...input,
        skills: [{ value: -3 }, { value: -0.5 }],
      });
      expect(result.spentByCategory.skills).toBe(0);
    });
  });
});
