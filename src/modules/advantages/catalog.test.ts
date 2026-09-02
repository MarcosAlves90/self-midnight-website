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
    expect(advantageCatalog).toMatchObject({
      ataque_aprimorado: { name: "Ataque Aprimorado", category: "combate" },
      especializacao: { name: "Especialização", category: "pericia" },
      sorte: { name: "Sorte", category: "sorte" },
      beneficio: { name: "Benefício", category: "geral" },
    });
  });

  it("centraliza busca e valida a definição básica", () => {
    expect(getAdvantageDefinition("sorte")).toBe(advantageCatalog.sorte);
    expect(getAdvantageDefinition("inexistente")).toBeUndefined();
    expect(validateAdvantageDefinition(advantageCatalog.sorte)).toEqual({ valid: true });
    expect(validateAdvantageDefinition({ ...advantageCatalog.sorte, costPerRank: 2 } as unknown as typeof advantageCatalog.sorte)).toEqual({
      valid: false,
      reason: "costPerRank deve ser 1",
    });
  });
});
