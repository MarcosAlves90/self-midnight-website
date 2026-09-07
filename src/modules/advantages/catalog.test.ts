import { describe, expect, expectTypeOf, it } from "vitest";

import {
  advantageCatalog,
  getAdvantageDefinition,
  validateAdvantageDefinition,
} from "./catalog";
import { getCompanionPowerPointBudget } from "./domain/companion-budget";
import { TEAMWORK_ADVANTAGE_ID } from "./domain/ids";

describe("catálogo de vantagens", () => {
  const definitions = () =>
    Object.values(advantageCatalog).filter(
      (advantage): advantage is NonNullable<typeof advantage> =>
        advantage !== undefined,
    );

  it("tipa IDs arbitrários como definição opcional", () => {
    expectTypeOf(advantageCatalog["unknown-id"]).toEqualTypeOf<
      import("./domain/types").AdvantageDefinition | undefined
    >();
  });

  it("oferece as quatro categorias e custo de um PP por graduação", () => {
    const categories = new Set(
      definitions().map((advantage) => advantage.category),
    );

    expect(categories).toEqual(
      new Set(["combate", "pericia", "sorte", "geral"]),
    );
    expect(
      definitions().every((advantage) => advantage.costPerRank === 1),
    ).toBe(true);
  });

  it("distingue vantagens graduadas, não graduadas e seus limites", () => {
    expect(advantageCatalog.ataque_aprimorado!.ranked).toBe(false);
    expect(advantageCatalog.ataque_poderoso!.ranked).toBe(true);
    expect(advantageCatalog.ataque_poderoso!.maxRanks).toBe(4);
    expect(advantageCatalog.rolamento_defensivo!.ranked).toBe(true);
  });

  it("expõe o ID canônico da vantagem Teamwork", () => {
    expect(TEAMWORK_ADVANTAGE_ID).toBe("trabalho_em_equipe");
    expect(advantageCatalog[TEAMWORK_ADVANTAGE_ID]).toMatchObject({
      name: "Trabalho em Equipe",
      ranked: false,
    });
  });

  it("contém nomes-base das quatro listas do livro", () => {
    const namesByCategory = (category: string) =>
      definitions()
        .filter((a) => a.category === category)
        .map((a) => a.name);
    expect(namesByCategory("combate")).toEqual(
      expect.arrayContaining([
        "Ataque Aprimorado",
        "Ataque Poderoso",
        "Defesa Aprimorada",
        "Crítico Aprimorado",
        "Rolamento Defensivo",
        "Sacar Rápido",
      ]),
    );
    expect(namesByCategory("pericia")).toEqual(
      expect.arrayContaining([
        "Especialização",
        "Inventor",
        "Memória Eidética",
        "Fascinar",
        "Linguista",
        "Bem Informado",
      ]),
    );
    expect(namesByCategory("sorte")).toEqual(
      expect.arrayContaining([
        "Sorte",
        "Esforço Extra",
        "Esforço Extraordinário",
        "Sorte do Aventureiro",
      ]),
    );
    expect(namesByCategory("geral")).toEqual(
      expect.arrayContaining([
        "Benefício",
        "Capanga",
        "Sidekick",
        "Equipamento",
        "Atrativo",
        "Liderança",
        "Impassível",
        "Trabalho em Equipe",
      ]),
    );
  });

  it("descreve Capanga e Sidekick sem inventar um limite fixo de graduação", () => {
    expect(advantageCatalog.capanga).toMatchObject({
      ranked: true,
      summary: expect.stringContaining("15"),
    });
    expect(advantageCatalog.capanga?.maxRanks).toBeUndefined();
    expect(advantageCatalog.sidekick).toMatchObject({
      name: "Sidekick",
      ranked: true,
      summary: expect.stringContaining("5"),
    });
  });

  it("calcula o orçamento de pontos de poder de cada entidade", () => {
    expect(getCompanionPowerPointBudget("capanga", 2)).toEqual({
      advantageId: "capanga",
      kind: "minion",
      pointsPerRank: 15,
      powerPoints: 30,
    });
    expect(getCompanionPowerPointBudget("sidekick", 3)).toEqual({
      advantageId: "sidekick",
      kind: "sidekick",
      pointsPerRank: 5,
      powerPoints: 15,
    });
    expect(getCompanionPowerPointBudget("equipamento", 1)).toBeUndefined();
    expect(getCompanionPowerPointBudget("capanga", 0)).toBeUndefined();
    expect(getCompanionPowerPointBudget("sidekick", 1.5)).toBeUndefined();
  });

  it("exige metadados completos e categorias representadas", () => {
    expect(definitions().length).toBeGreaterThanOrEqual(40);
    for (const advantage of definitions()) {
      expect(advantage).toMatchObject({
        id: expect.any(String),
        name: expect.any(String),
        category: expect.any(String),
        ranked: expect.any(Boolean),
        costPerRank: 1,
        summary: expect.any(String),
      });
      expect(validateAdvantageDefinition(advantage)).toEqual({ valid: true });
    }
  });

  it("centraliza busca e valida a definição básica", () => {
    expect(getAdvantageDefinition("sorte")).toBe(advantageCatalog.sorte);
    expect(getAdvantageDefinition("inexistente")).toBeUndefined();
    expect(advantageCatalog["inexistente"]).toBeUndefined();
    expect(getAdvantageDefinition("ferramentas_aprimoradas")).toBe(
      advantageCatalog.ferramentas_aprimoradas,
    );
    expect(validateAdvantageDefinition(advantageCatalog.sorte!)).toEqual({
      valid: true,
    });
    expect(
      validateAdvantageDefinition({
        ...advantageCatalog.sorte!,
        costPerRank: 2,
      } as never),
    ).toEqual({
      valid: false,
      reason: "costPerRank deve ser 1",
    });
    expect(
      validateAdvantageDefinition({
        ...advantageCatalog.sorte!,
        category: "desconhecida",
      } as never),
    ).toEqual({ valid: false, reason: "category inválida" });
    expect(
      validateAdvantageDefinition({
        ...advantageCatalog.sorte!,
        ranked: "sim",
      } as never),
    ).toEqual({ valid: false, reason: "ranked deve ser booleano" });
  });
});
