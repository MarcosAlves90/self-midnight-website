import { describe, expect, it } from "vitest";

import type { CharacterBudgetInput } from "./types";
import { validateCharacterBuild } from "./validation";

const perceptionPower: CharacterBudgetInput["powers"][number] = {
  id: "power-1",
  name: "Olhar Paralisante",
  effects: [
    {
      id: "effect-1",
      name: "Aflição",
      baseCost: 2,
      description: "",
      category: "ataque",
      action: "padrao",
      range: "percepcao",
      duration: "instantaneo",
    },
  ],
  rank: 11,
  descriptors: [],
  modifiers: [],
};

const closeAttackPower: CharacterBudgetInput["powers"][number] = {
  ...perceptionPower,
  id: "power-2",
  name: "Soco Energizado",
  effects: [
    {
      ...perceptionPower.effects[0],
      id: "effect-2",
      range: "perto",
    },
  ],
  rank: 9,
};

const baseInput: CharacterBudgetInput = {
  powerLevel: 10,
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
};

describe("validateCharacterBuild", () => {
  it("agrega orçamento, vantagens, perícias, defesas, poderes e itens não avaliáveis em ordem estável", () => {
    const report = validateCharacterBuild({
      ...baseInput,
      extraPoints: -150,
      defenses: {
        aparar: 21,
        esquiva: 22,
        fortitude: 23,
        resistencia: 1,
        vontade: 0,
      },
      skills: [{ value: 21, others: 1 }],
      advantages: [
        { id: "unknown", advantageId: "inexistente", ranks: 1 },
        { id: "unranked", advantageId: "ataque_acurado", ranks: 2 },
        { id: "too-many", advantageId: "sorte", ranks: 6 },
        { id: "duplicate-a", advantageId: "interpor", ranks: 1 },
        { id: "duplicate-b", advantageId: "interpor", ranks: 1 },
      ],
      powers: [
        perceptionPower,
        {
          ...closeAttackPower,
          effectOptions: { missing: { rank: 1 } },
        },
      ],
    });

    expect(report.violations.map((violation) => violation.code)).toEqual([
      "budget.exceeded",
      "advantage.unknown",
      "advantage.unranked-ranks",
      "advantage.max-ranks",
      "advantage.duplicate",
      "skill.limit",
      "defense.pair-limit",
      "defense.pair-limit",
      "defense.pair-limit",
      "defense.legacy-toughness-purchase",
      "power.rank-limit",
      "power.attack-profile-missing",
      "power.effect-option-unknown",
    ]);
  });

  it("retorna orçamento derivado e sinaliza saldo negativo", () => {
    const report = validateCharacterBuild({
      ...baseInput,
      powerLevel: 1,
      defenses: {
        ...baseInput.defenses,
        aparar: 16,
      },
    });

    expect(report.budget.remaining).toBe(-1);
    expect(report.violations[0]).toMatchObject({
      code: "budget.exceeded",
      path: "budget.remaining",
      severity: "error",
      actual: -1,
      limit: 0,
    });
  });

  it("sinaliza vantagens desconhecidas, graus inválidos, maxRanks e duplicidade por advantageId", () => {
    const report = validateCharacterBuild({
      ...baseInput,
      advantages: [
        { id: "unknown", advantageId: "nao_existe", ranks: 0 },
        { id: "zero", advantageId: "ataque_preciso", ranks: 0 },
        { id: "unranked", advantageId: "ferramentas_improvisadas", ranks: 2 },
        { id: "max", advantageId: "sorte", ranks: 6 },
        { id: "first", advantageId: "interpor", ranks: 1 },
        { id: "second", advantageId: "interpor", ranks: 1 },
        { id: "ranked-first", advantageId: "ataque_corpo_a_corpo", ranks: 1 },
        { id: "ranked-second", advantageId: "ataque_corpo_a_corpo", ranks: 2 },
      ],
    });

    expect(report.violations).toEqual([
      expect.objectContaining({
        code: "advantage.unknown",
        path: "advantages[0].advantageId",
        severity: "warning",
      }),
      expect.objectContaining({
        code: "advantage.ranks-invalid",
        path: "advantages[0].ranks",
        severity: "error",
        actual: 0,
        limit: 1,
      }),
      expect.objectContaining({
        code: "advantage.ranks-invalid",
        path: "advantages[1].ranks",
        severity: "error",
        actual: 0,
        limit: 1,
      }),
      expect.objectContaining({
        code: "advantage.unranked-ranks",
        path: "advantages[2].ranks",
        severity: "error",
        actual: 2,
        limit: 1,
      }),
      expect.objectContaining({
        code: "advantage.max-ranks",
        path: "advantages[3].ranks",
        severity: "error",
        actual: 6,
        limit: 5,
      }),
      expect.objectContaining({
        code: "advantage.duplicate",
        path: "advantages[5].advantageId",
        severity: "error",
      }),
      expect.objectContaining({
        code: "advantage.duplicate",
        path: "advantages[7].advantageId",
        severity: "error",
      }),
    ]);
  });

  it("sinaliza perícia acima do teto NP + 10 usando value e others", () => {
    const report = validateCharacterBuild({
      ...baseInput,
      skills: [{ value: 19, others: 2 }],
    });

    expect(report.violations).toEqual([
      expect.objectContaining({
        code: "skill.limit",
        path: "skills[0]",
        severity: "error",
        actual: 21,
        limit: 20,
      }),
    ]);
  });

  it("sinaliza os três pares de defesa acima de 2x NP", () => {
    const report = validateCharacterBuild({
      ...baseInput,
      defenses: {
        aparar: 20,
        esquiva: 21,
        fortitude: 22,
        resistencia: 1,
        vontade: 0,
      },
    });

    expect(report.violations.filter(({ code }) => code === "defense.pair-limit")
      .map(({ path }) => path)).toEqual([
      "defenses.esquiva+resistencia",
      "defenses.aparar+resistencia",
      "defenses.fortitude+vontade",
    ]);
    expect(report.violations).toContainEqual(expect.objectContaining({
      code: "defense.legacy-toughness-purchase", severity: "warning", actual: 1,
    }));
  });

  it("validates final Dodge and Toughness without charging for derived ranks", () => {
    const report = validateCharacterBuild({
      ...baseInput,
      attributes: [{ id: "AGI", value: 8 }, { id: "VIG", value: 8 }],
      defenses: { ...baseInput.defenses, esquiva: 5 },
    });
    expect(report.budget.spentByCategory.defenses).toBe(5);
    expect(report.violations).toContainEqual(expect.objectContaining({
      code: "defense.pair-limit", path: "defenses.esquiva+resistencia", actual: 21, limit: 20,
    }));
  });

  it("does not reject a purchased defense offset by a negative governing ability", () => {
    const report = validateCharacterBuild({
      ...baseInput,
      attributes: [{ id: "AGI", value: -1 }],
      defenses: { ...baseInput.defenses, esquiva: 21 },
    });
    expect(report.budget.spentByCategory.defenses).toBe(21);
    expect(report.violations.some(({ code }) => code === "defense.pair-limit")).toBe(false);
  });

  it("usa alcance efetivo para poder acima e dentro do limite calculável", () => {
    const report = validateCharacterBuild({
      ...baseInput,
      powers: [
        {
          ...closeAttackPower,
          rank: 11,
          effectOptions: { "effect-2": { range: "percepcao" } },
        },
        {
          ...perceptionPower,
          id: "power-3",
          rank: 10,
        },
      ],
    });

    expect(report.violations).toEqual([
      expect.objectContaining({
        code: "power.rank-limit",
        path: "powers[0].effects[0]",
        severity: "error",
        actual: 11,
        limit: 10,
      }),
    ]);
  });

  it("marca ataque sem perfil suficiente como not-evaluable, sem erro falso", () => {
    const report = validateCharacterBuild({
      ...baseInput,
      powers: [closeAttackPower],
    });

    expect(report.violations).toEqual([
      expect.objectContaining({
        code: "power.attack-profile-missing",
        path: "powers[0].effects[0]",
        severity: "not-evaluable",
      }),
    ]);
  });

  it("preserva e sinaliza item desconhecido em opções de efeito", () => {
    const report = validateCharacterBuild({
      ...baseInput,
      powers: [
        {
          ...perceptionPower,
          rank: 10,
          effectOptions: { missing: { rank: 3 } },
        },
      ],
    });

    expect(report.violations).toEqual([
      expect.objectContaining({
        code: "power.effect-option-unknown",
        path: "powers[0].effectOptions.missing",
        severity: "not-evaluable",
      }),
    ]);
  });

  it("sinaliza Reaction aplicada a ação não suportada sem lançar durante a edição", () => {
    const report = validateCharacterBuild({
      ...baseInput,
      powers: [
        {
          ...perceptionPower,
          rank: 4,
          effects: [{ ...perceptionPower.effects[0], action: "movimento" }],
          modifiers: [
            {
              id: "reaction-1",
              modifierId: "reacao",
              modifier: {
                id: "reacao",
                name: "Reação",
                type: "extra",
                costPerRank: 1,
                description: "Muda a ação para reação.",
              },
              appliesTo: ["effect-1"],
            },
          ],
        },
      ],
    });

    expect(report.violations).toEqual([
      expect.objectContaining({
        code: "power.reaction-action-invalid",
        path: "powers[0].modifiers[0]",
        severity: "error",
      }),
    ]);
  });

  it("sinaliza Reaction sem circunstância configurada", () => {
    const report = validateCharacterBuild({
      ...baseInput,
      powerLevel: 20,
      powers: [
        {
          ...perceptionPower,
          rank: 4,
          modifiers: [
            {
              id: "reaction-1",
              modifierId: "reacao",
              modifier: {
                id: "reacao",
                name: "Reação",
                type: "extra",
                costPerRank: 1,
                description: "Muda a ação para reação.",
              },
              appliesTo: ["effect-1"],
            },
          ],
        },
      ],
    });

    expect(report.violations).toEqual([
      expect.objectContaining({
        code: "power.reaction-trigger-missing",
        path: "powers[0].effectOptions.effect-1.reactionTrigger",
        severity: "error",
      }),
    ]);
  });

  it("marca entrada incompleta como não avaliável sem lançar exceção", () => {
    const incomplete = {
      ...baseInput,
      defenses: undefined,
    } as unknown as CharacterBudgetInput;

    expect(() => validateCharacterBuild(incomplete)).not.toThrow();
    expect(validateCharacterBuild(incomplete).violations).toEqual([
      expect.objectContaining({
        code: "input.incomplete",
        path: "defenses",
        severity: "not-evaluable",
      }),
    ]);
  });

  it("atributo com MAX_SAFE_INTEGER não propaga PrecisionOverflowError; retorna not-evaluable", () => {
    const report = validateCharacterBuild({
      ...baseInput,
      attributes: [{ id: "forca", value: Number.MAX_SAFE_INTEGER }],
    });

    expect(report.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "budget.precision-overflow",
          path: "budget",
          severity: "not-evaluable",
        }),
      ]),
    );
    expect(Number.isNaN(report.budget.totalSpent)).toBe(true);
    expect(Number.isNaN(report.budget.remaining)).toBe(true);
    expect(report.violations.some((v) => v.code === "budget.exceeded")).toBe(
      false,
    );
  });
});

describe("Skill Mastery choices (Deluxe Handbook pp. 131, 140)", () => {
  const mastery = {
    id: "maestria-record",
    advantageId: "maestria_em_pericia",
    ranks: 2,
  };
  const skills = [
    { id: "investigation", value: 2 },
    { id: "persuasion", value: 3 },
    { id: "template", value: 0, isTemplate: true },
  ];

  it("charges one PP per distinct choice without imposing a new training requirement", () => {
    const result = validateCharacterBuild({
      ...baseInput,
      skills: [...skills, { id: "untrained", value: 0 }],
      advantages: [
        { ...mastery, masteredSkillIds: ["investigation", "untrained"] },
      ],
    });
    expect(result.budget.spentByCategory.advantages).toBe(2);
    expect(
      result.violations.filter(({ code }) =>
        code.startsWith("advantage.skill-mastery"),
      ),
    ).toEqual([]);
  });

  it("reports missing or stale legacy selections without rewriting a restored sheet", () => {
    const reopened = JSON.parse(
      JSON.stringify({
        ...baseInput,
        skills,
        advantages: [
          { ...mastery, masteredSkillIds: ["missing-from-sheet", null] },
        ],
      }),
    ) as CharacterBudgetInput;
    const before = structuredClone(reopened);
    const result = validateCharacterBuild(reopened);
    expect(result.budget.spentByCategory.advantages).toBe(2);
    expect(result.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "advantage.skill-mastery-selection-unknown",
          path: "advantages[0].masteredSkillIds[0]",
          severity: "not-evaluable",
        }),
        expect.objectContaining({
          code: "advantage.skill-mastery-selection-missing",
          severity: "not-evaluable",
          actual: 1,
          limit: 2,
        }),
      ]),
    );
    expect(reopened).toEqual(before);
  });

  it("reports duplicate and excess purchases separately and rejects templates as candidates for evaluation", () => {
    const result = validateCharacterBuild({
      ...baseInput,
      skills,
      advantages: [
        {
          ...mastery,
          masteredSkillIds: ["investigation", "investigation", "persuasion"],
        },
      ],
    });
    expect(result.violations.map(({ code }) => code)).toEqual([
      "advantage.skill-mastery-excess",
      "advantage.skill-mastery-duplicate",
    ]);
    const template = validateCharacterBuild({
      ...baseInput,
      skills,
      advantages: [{ ...mastery, ranks: 1, masteredSkillIds: ["template"] }],
    });
    expect(template.violations[0].severity).toBe("not-evaluable");
  });
});
