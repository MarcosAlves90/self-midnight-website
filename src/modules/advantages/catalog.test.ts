import { describe, expect, expectTypeOf, it } from "vitest";

import {
  advantageCatalog,
  getAdvantageDefinition,
  getAdvantageRankLimit,
  validateAdvantageDefinition,
} from "./catalog";
import { getCompanionPowerPointBudget } from "./domain/companion-budget";
import { TEAMWORK_ADVANTAGE_ID } from "./domain/ids";

describe("catálogo de vantagens", () => {
  const canonicalIds = [
    "ataque_acurado",
    "ataque_tudo_ou_nada",
    "estrangulamento",
    "ataque_corpo_a_corpo",
    "ataque_defensivo",
    "rolamento_defensivo",
    "esquiva_aprimorada",
    "agarrar_rapido",
    "ambiente_favorito",
    "finesse_de_agarrar",
    "mira_aprimorada",
    "critico_aprimorado",
    "defesa_aprimorada",
    "desarme_aprimorado",
    "agarrar_aprimorado",
    "imobilizacao_aprimorada",
    "iniciativa_aprimorada",
    "quebrar_aprimorado",
    "derrubar_aprimorado",
    "arma_improvisada",
    "mover_por_acao",
    "ataque_poderoso",
    "ataque_preciso",
    "lutar_caido",
    "sacar_rapido",
    "ataque_a_distancia",
    "redirecionar",
    "preparar_aliado",
    "derrubada",
    "maestria_em_arremesso",
    "esquiva_sobrenatural",
    "travar_arma",
    "quebrar_arma",
    "sortudo_iniciante",
    "inspiracao",
    "lideranca",
    "sorte",
    "tomar_iniciativa",
    "esforco_supremo",
    "avaliacao",
    "beneficio",
    "duro_de_matar",
    "memoria_eidetica",
    "equipamento",
    "esforco_extraordinario",
    "impassivel",
    "grande_resistencia",
    "levantar_instantaneamente",
    "interpor",
    "capanga",
    "segunda_chance",
    "sidekick",
    "trabalho_em_equipe",
    "transe",
    "finta_agil",
    "empatia_animal",
    "artifice",
    "atrativo",
    "conectado",
    "contatos",
    "atordoar",
    "fascinar",
    "inimigo_favorito",
    "ocultar_se_a_plena_vista",
    "ferramentas_improvisadas",
    "inventor",
    "faz_tudo",
    "linguista",
    "ritualista",
    "maestria_em_pericia",
    "sobressaltar",
    "provocar",
    "rastreamento",
    "bem_informado",
  ] as const;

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

  it("cobre exatamente o inventário canônico das páginas 131 a 141", () => {
    expect(
      new Set(Object.keys(advantageCatalog)),
      "CANONICAL_ADVANTAGE_CATALOG_INCOMPLETE",
    ).toEqual(new Set(canonicalIds));
    expect(Object.keys(advantageCatalog)).toHaveLength(74);
  });

  it("distingue vantagens graduadas, não graduadas e seus limites", () => {
    expect(advantageCatalog.ataque_acurado!.ranked).toBe(false);
    expect(advantageCatalog.ataque_poderoso!.ranked).toBe(false);
    expect(advantageCatalog.ataque_preciso!.ranked).toBe(true);
    expect(advantageCatalog.ataque_preciso!.maxRanks).toBe(4);
    expect(advantageCatalog.rolamento_defensivo!.ranked).toBe(true);
    expect(advantageCatalog.sorte!.rankLimit).toEqual({
      kind: "half_power_level",
    });
  });

  it("expõe o ID canônico da vantagem Teamwork", () => {
    expect(TEAMWORK_ADVANTAGE_ID).toBe("trabalho_em_equipe");
    expect(advantageCatalog[TEAMWORK_ADVANTAGE_ID]).toMatchObject({
      name: "Trabalho em Equipe",
      ranked: false,
    });
  });

  it("resolve o limite dinâmico de Sorte pelo nível de poder", () => {
    expect(getAdvantageRankLimit(advantageCatalog.sorte!, 10)).toBe(5);
    expect(getAdvantageRankLimit(advantageCatalog.sorte!, 11)).toBe(5);
    expect(getAdvantageRankLimit(advantageCatalog.sorte!, 1)).toBe(0);
    expect(getAdvantageRankLimit(advantageCatalog.atrativo!, 10)).toBe(2);
    expect(getAdvantageRankLimit(advantageCatalog.sorte!)).toBeUndefined();
  });

  it("contém nomes-base das quatro listas do livro", () => {
    const namesByCategory = (category: string) =>
      definitions()
        .filter((a) => a.category === category)
        .map((a) => a.name);
    expect(namesByCategory("combate")).toEqual(
      expect.arrayContaining([
        "Ataque Acurado",
        "Ataque Poderoso",
        "Defesa Aprimorada",
        "Crítico Aprimorado",
        "Rolamento Defensivo",
        "Sacar Rápido",
      ]),
    );
    expect(namesByCategory("pericia")).toEqual(
      expect.arrayContaining([
        "Inventor",
        "Fascinar",
        "Idiomas",
        "Bem Informado",
      ]),
    );
    expect(namesByCategory("sorte")).toEqual(
      expect.arrayContaining([
        "Sorte",
        "Inspiração",
        "Liderança",
        "Esforço Supremo",
      ]),
    );
    expect(namesByCategory("geral")).toEqual(
      expect.arrayContaining([
        "Benefício",
        "Capanga",
        "Sidekick",
        "Equipamento",
        "Avaliação",
        "Memória Eidética",
        "Trabalho em Equipe",
        "Transe",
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
    expect(definitions().length).toBe(74);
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
    expect(getAdvantageDefinition("ferramentas_improvisadas")).toBe(
      advantageCatalog.ferramentas_improvisadas,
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
    expect(
      validateAdvantageDefinition({
        ...advantageCatalog.sorte!,
        rankLimit: { kind: "invalid" },
      } as never),
    ).toEqual({ valid: false, reason: "rankLimit inválido" });
  });
});
