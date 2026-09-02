import { describe, expect, it } from "vitest";

import {
  advantageCatalog,
  getAdvantageDefinition,
  validateAdvantageDefinition,
} from "./catalog";

describe("catálogo de vantagens", () => {
  it("oferece as quatro categorias e custo de um PP por graduação", () => {
    const categories = new Set(Object.values(advantageCatalog).map((advantage) => advantage.category));

    expect(categories).toEqual(new Set(["combate", "pericia", "sorte", "geral"]));
    expect(Object.values(advantageCatalog).every((advantage) => advantage.costPerRank === 1)).toBe(true);
  });

  it("distingue vantagens graduadas, não graduadas e seus limites", () => {
    expect(advantageCatalog.ataque_aprimorado.ranked).toBe(false);
    expect(advantageCatalog.ataque_poderoso.ranked).toBe(true);
    expect(advantageCatalog.ataque_poderoso.maxRanks).toBe(4);
  });

  it("contém nomes-base das quatro listas do livro", () => {
    const namesByCategory = (category: string) => Object.values(advantageCatalog).filter((a) => a.category === category).map((a) => a.name);
    expect(namesByCategory("combate")).toEqual(expect.arrayContaining(["Ataque Aprimorado", "Ataque Poderoso", "Defesa Aprimorada", "Crítico Aprimorado", "Sacar Rápido"]));
    expect(namesByCategory("pericia")).toEqual(expect.arrayContaining(["Especialização", "Inventor", "Memória Eidética", "Fascinar", "Linguista", "Bem Informado"]));
    expect(namesByCategory("sorte")).toEqual(expect.arrayContaining(["Sorte", "Esforço Extra", "Esforço Extraordinário", "Sorte do Aventureiro"]));
    expect(namesByCategory("geral")).toEqual(expect.arrayContaining(["Benefício", "Capanga", "Equipamento", "Atrativo", "Liderança", "Impassível", "Trabalho em Equipe"]));
  });

  it("exige metadados completos e categorias representadas", () => {
    expect(Object.values(advantageCatalog).length).toBeGreaterThanOrEqual(40);
    for (const advantage of Object.values(advantageCatalog)) {
      expect(advantage).toMatchObject({ id: expect.any(String), name: expect.any(String), category: expect.any(String), ranked: expect.any(Boolean), costPerRank: 1, summary: expect.any(String) });
      expect(validateAdvantageDefinition(advantage)).toEqual({ valid: true });
    }
  });

  it("centraliza busca e valida a definição básica", () => {
    expect(getAdvantageDefinition("sorte")).toBe(advantageCatalog.sorte);
    expect(getAdvantageDefinition("inexistente")).toBeUndefined();
    expect(advantageCatalog["inexistente"]).toBeUndefined();
    expect(getAdvantageDefinition("ferramentas_aprimoradas")).toBe(advantageCatalog.ferramentas_aprimoradas);
    expect(validateAdvantageDefinition(advantageCatalog.sorte)).toEqual({ valid: true });
    expect(validateAdvantageDefinition({ ...advantageCatalog.sorte, costPerRank: 2 } as unknown as typeof advantageCatalog.sorte)).toEqual({
      valid: false,
      reason: "costPerRank deve ser 1",
    });
    expect(validateAdvantageDefinition({ ...advantageCatalog.sorte, category: "desconhecida" } as never)).toEqual({ valid: false, reason: "category inválida" });
    expect(validateAdvantageDefinition({ ...advantageCatalog.sorte, ranked: "sim" } as never)).toEqual({ valid: false, reason: "ranked deve ser booleano" });
  });
});
