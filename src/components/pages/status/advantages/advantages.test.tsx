import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type {
  CharacterSheetContextType,
  CharacterSheetState,
} from "@/contexts/CharacterSheetContext";
import type { CharacterBuildReport } from "@/modules/character-build";
import { validateCharacterBuild } from "@/modules/character-build";
import type { AdvantageInstance } from "@/modules/advantages";
import type { Skill } from "@/lib/types/character";
import AdvancedStatus from "@/components/pages/status/advanced-status/advanced-status";
import StatusPageContent from "@/components/pages/status/status-page-content";
import AdvantagesSection from "./index";
import AdvantageDetails from "./advantage-details";
import { getAdvantageDefinition } from "@/modules/advantages";
import {
  changeAdvantageNotes,
  changeAdvantageRanks,
  createVisibleAdvantageAddition,
  createAdvantageInstance,
  filterAdvantageDefinitions,
  reconcileVisibleAdvantageSelection,
  removeAdvantage,
} from "./advantage-list";

const sheetContextRef = vi.hoisted(() => ({
  current: {} as Partial<CharacterSheetContextType>,
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: null }),
}));

vi.mock("@/contexts/CharacterContext", () => ({
  useCharacter: () => ({ selectedCharacter: null }),
}));

vi.mock("@/contexts/CharacterSheetContext", () => ({
  useCharacterSheet: () => sheetContextRef.current,
}));

vi.mock("@/contexts/AttributesContext", () => ({
  useAttributesContext: () => ({
    attributes: sheetContextRef.current.state?.attributes ?? [],
  }),
}));

vi.mock("@/contexts/SkillsContext", () => ({
  useSkillsContext: () => ({
    skills: sheetContextRef.current.state?.skills ?? [],
  }),
}));

vi.mock("@/contexts/StatusContext", () => ({
  useStatusContext: () => ({
    powerLevel: sheetContextRef.current.state?.status.powerLevel ?? 10,
    updatePowerLevel: vi.fn(),
    extraPoints: sheetContextRef.current.state?.status.extraPoints ?? 0,
    updateExtraPoints: vi.fn(),
  }),
}));

vi.mock("@/contexts/DefensesContext", () => ({
  useDefenses: () => ({
    defenses: sheetContextRef.current.state?.defenses ?? emptyDefenses(),
    updateDefense: vi.fn(),
  }),
}));

vi.mock("@/components/pages/status/attributes-grid", () => ({
  default: () => <section aria-label="Atributos">Atributos</section>,
}));

vi.mock("@/components/pages/status/skills", () => ({
  default: () => <section aria-label="Perícias">Perícias</section>,
}));

vi.mock("@/modules/powers/ui", () => ({
  default: () => <section aria-label="Poderes">Poderes</section>,
}));

vi.mock("next/dynamic", () => ({
  default: () => () => <section aria-label="Poderes">Poderes</section>,
}));

const advantages: AdvantageInstance[] = [
  {
    id: "adv-attack",
    advantageId: "ataque_preciso",
    ranks: 3,
    notes: "Só com espada.",
  },
  {
    id: "adv-unknown",
    advantageId: "vantagem_perdida",
    ranks: 2,
    notes: "Importada de ficha antiga.",
  },
];

describe("AdvantagesSection", () => {
  it("renders an accessible mastered-skill selector for every Skill Mastery rank", () => {
    const mastery: AdvantageInstance = {
      id: "adv-mastery",
      advantageId: "maestria_em_pericia",
      ranks: 2,
    };
    const skills: Skill[] = [
      { id: "INVESTIGACAO", name: "Investigação", attribute: "INT" },
      { id: "INTIMIDACAO", name: "Intimidação", attribute: "PRE" },
    ];
    const markup = renderToStaticMarkup(
      <AdvantageDetails
        advantage={mastery}
        definition={getAdvantageDefinition(mastery.advantageId)}
        skills={skills}
        violations={[]}
        isEditMode
        rankLimit={undefined}
        onRanksChange={vi.fn()}
        onMasteredSkillIdsChange={vi.fn()}
        onAdditionalLanguagesChange={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    expect(markup).toContain("Perícias dominadas");
    expect(markup).toContain('aria-label="Perícia dominada (grau 1)"');
    expect(markup).toContain('aria-label="Perícia dominada (grau 2)"');
    expect(markup).toContain("Investigação");
    expect(markup).toContain("Intimidação");
  });

  it("stores selected mastery skills by rank and trims selections when ranks decrease", async () => {
    const mastery: AdvantageInstance = {
      id: "adv-mastery",
      advantageId: "maestria_em_pericia",
      ranks: 2,
      masteredSkillIds: [null, null],
    };
    type ChangeMasteredSkills = (
      advantages: AdvantageInstance[],
      instanceId: string,
      skillIds: Array<string | null>,
    ) => AdvantageInstance[];
    const loadedModule = (await import("./advantage-list")) as unknown as {
      changeAdvantageMasteredSkillIds?: ChangeMasteredSkills;
    };
    const changeMasteredSkillIds = loadedModule.changeAdvantageMasteredSkillIds;
    expect(typeof changeMasteredSkillIds).toBe("function");
    if (!changeMasteredSkillIds) {
      throw new Error("expected the Skill Mastery update helper to exist");
    }
    const assigned = changeMasteredSkillIds([mastery], mastery.id, [
      "INVESTIGACAO",
      "INTIMIDACAO",
    ]);

    expect(assigned[0].masteredSkillIds).toEqual([
      "INVESTIGACAO",
      "INTIMIDACAO",
    ]);
    expect(
      changeAdvantageRanks(assigned, mastery.id, 1)[0].masteredSkillIds,
    ).toEqual(["INVESTIGACAO"]);
  });

  it("renders catalog advantages with category, ranks, cost, summary and accessible edit controls", () => {
    setSheetContext({
      advantages,
      report: {
        ...buildReport({ advantages }),
        budget: {
          ...buildReport({ advantages }).budget,
          spentByCategory: {
            ...buildReport({ advantages }).budget.spentByCategory,
            advantages: 9,
          },
        },
      },
    });

    const markup = renderToStaticMarkup(
      <AdvantagesSection initialIsEditMode />,
    );

    expect(markup).toContain("Vantagens");
    expect(markup).toContain("Ataque Preciso");
    expect(markup).toContain("Combate");
    expect(markup).toContain(">3</td>");
    expect(markup).not.toContain("Ignora penalidades de ataque por cobertura ou ocultação");
    expect(markup).toContain("Buscar vantagens");
    expect(markup).toContain("Filtrar categoria");
    expect(markup).toContain("Selecionar vantagem");
    expect(markup).toContain("Notas de Ataque Preciso");
    expect(markup).toContain("Configuração");
    expect(markup).not.toContain("Remover Ataque Preciso");
    expect(markup).toContain("Total em vantagens");
    expect(markup).toContain("9 PP");
  });

  it("preserves and flags unknown advantages instead of dropping them", () => {
    setSheetContext({
      advantages,
      report: buildReport({ advantages }),
    });

    const markup = renderToStaticMarkup(<AdvantagesSection />);

    expect(markup).toContain("vantagem_perdida");
    expect(markup).toContain("Vantagem desconhecida");
    expect(markup).toContain("Custo não avaliado");
    expect(markup).toContain("Notas de Vantagem desconhecida");
    expect(markup).not.toContain("Importada de ficha antiga.");
  });

  it("renders an empty state with catalog selection controls", () => {
    setSheetContext({
      advantages: [],
      report: buildReport({ advantages: [] }),
    });

    const markup = renderToStaticMarkup(
      <AdvantagesSection initialIsEditMode />,
    );

    expect(markup).toContain("Nenhuma vantagem adicionada");
    expect(markup).toContain("Selecionar vantagem");
  });
});

describe("advantage editor helpers", () => {
  it("filters catalog definitions by category and search text", () => {
    const filtered = filterAdvantageDefinitions({
      category: "combate",
      searchTerm: "preciso",
    });

    expect(filtered.map((definition) => definition.id)).toEqual([
      "ataque_preciso",
    ]);
  });

  it("creates stable client instances and clamps ranks by ranked/maxRanks rules", () => {
    expect(createAdvantageInstance("sorte", () => "adv-stable")).toEqual({
      id: "adv-stable",
      advantageId: "sorte",
      ranks: 1,
    });

    expect(
      changeAdvantageRanks(
        [
          { id: "ranked", advantageId: "inspiracao", ranks: 1 },
          { id: "unranked", advantageId: "interpor", ranks: 1 },
        ],
        "ranked",
        99,
      ),
    ).toEqual([
      { id: "ranked", advantageId: "inspiracao", ranks: 5 },
      { id: "unranked", advantageId: "interpor", ranks: 1 },
    ]);

    expect(
      changeAdvantageRanks(
        [{ id: "unranked", advantageId: "interpor", ranks: 1 }],
        "unranked",
        4,
      ),
    ).toEqual([{ id: "unranked", advantageId: "interpor", ranks: 1 }]);
  });

  it("reconciles stale selected definitions to a visible deterministic option", () => {
    const visibleDefinitions = filterAdvantageDefinitions({
      category: "combate",
      searchTerm: "preciso",
    });

    expect(
      reconcileVisibleAdvantageSelection("sorte", visibleDefinitions),
    ).toBe("ataque_preciso");
    expect(
      reconcileVisibleAdvantageSelection("ataque_preciso", visibleDefinitions),
    ).toBe("ataque_preciso");
    expect(reconcileVisibleAdvantageSelection("sorte", [])).toBe("");
  });

  it("adds only the currently visible selected definition", () => {
    const visibleDefinitions = filterAdvantageDefinitions({
      category: "combate",
      searchTerm: "preciso",
    });
    const original = [{ id: "adv-1", advantageId: "sorte", ranks: 1 }];

    expect(
      createVisibleAdvantageAddition({
        advantages: original,
        selectedDefinitionId: "sorte",
        visibleDefinitions,
        makeId: () => "adv-visible",
      }),
    ).toEqual([
      { id: "adv-1", advantageId: "sorte", ranks: 1 },
      { id: "adv-visible", advantageId: "ataque_preciso", ranks: 1 },
    ]);

    expect(
      createVisibleAdvantageAddition({
        advantages: original,
        selectedDefinitionId: "sorte",
        visibleDefinitions: [],
        makeId: () => "adv-hidden",
      }),
    ).toEqual(original);
  });

  it("accumulates an already selected ranked advantage in one instance without exceeding maxRanks", () => {
    const visibleDefinitions = filterAdvantageDefinitions({
      category: "combate",
      searchTerm: "preciso",
    });
    const original = [{ id: "adv-1", advantageId: "ataque_preciso", ranks: 3 }];

    const increased = createVisibleAdvantageAddition({
      advantages: original,
      selectedDefinitionId: "ataque_preciso",
      visibleDefinitions,
      makeId: () => "adv-duplicate",
    });

    expect(increased).toEqual([
      { id: "adv-1", advantageId: "ataque_preciso", ranks: 4 },
    ]);
    expect(
      createVisibleAdvantageAddition({
        advantages: increased,
        selectedDefinitionId: "ataque_preciso",
        visibleDefinitions,
        makeId: () => "adv-over-max",
      }),
    ).toEqual([{ id: "adv-1", advantageId: "ataque_preciso", ranks: 4 }]);
  });

  it("updates notes and removes instances immutably", () => {
    const original = [{ id: "adv-1", advantageId: "sorte", ranks: 1 }];

    expect(changeAdvantageNotes(original, "adv-1", "Usar no final.")).toEqual([
      {
        id: "adv-1",
        advantageId: "sorte",
        ranks: 1,
        notes: "Usar no final.",
      },
    ]);
    expect(original).toEqual([{ id: "adv-1", advantageId: "sorte", ranks: 1 }]);
    expect(removeAdvantage(original, "adv-1")).toEqual([]);
  });
});

describe("status integration with the character build report", () => {
  it("keeps skills in Status and reads powers before advantages", () => {
    setSheetContext({
      advantages,
      report: buildReport({ advantages }),
    });

    const markup = renderToStaticMarkup(<StatusPageContent />);
    const powersIndex = markup.indexOf('aria-label="Poderes"');
    const advantagesIndex = markup.indexOf(
      'aria-labelledby="advantages-heading"',
    );

    expect(markup).toContain("Atributos");
    expect(markup).toContain("Progressão");
    expect(markup).toContain("Perícias");
    expect(powersIndex).toBeGreaterThan(-1);
    expect(advantagesIndex).toBeGreaterThan(-1);
    expect(powersIndex).toBeLessThan(advantagesIndex);
    expect(markup.indexOf("Perícias")).toBeLessThan(powersIndex);
  });

  it("keeps the fixed-layout table and readable controls in Status", () => {
    setSheetContext({
      advantages,
      report: buildReport({ advantages }),
    });

    const markup = renderToStaticMarkup(
      <AdvantagesSection initialIsEditMode />,
    );

    expect(markup).toMatch(
      /class="[^"]*table-fixed"[^>]*aria-label="Vantagens adquiridas"/,
    );
    expect(markup).toMatch(
      /id="advantage-category"[^>]*aria-label="Filtrar categoria"/,
    );
    expect(markup).toMatch(
      /id="advantage-definition"[^>]*aria-label="Selecionar vantagem"/,
    );
  });

  it("renders budget balance and violations from the shared domain report", () => {
    const report = buildReport({
      powerLevel: 1,
      advantages: [
        { id: "lucky", advantageId: "sorte", ranks: 5 },
        { id: "unknown", advantageId: "vantagem_perdida", ranks: 1 },
      ],
      defenses: {
        aparar: 10,
        esquiva: 0,
        fortitude: 0,
        resistencia: 11,
        vontade: 0,
      },
    });
    setSheetContext({ report });

    const markup = renderToStaticMarkup(<AdvancedStatus />);

    expect(markup).toContain("Saldo");
    expect(markup).toContain("-11 PP");
    expect(markup).toContain("Vantagens");
    expect(markup).toContain("5");
    expect(markup).toContain("Gastos excedem os pontos de poder disponíveis.");
    expect(markup).toContain("Vantagem não encontrada no catálogo");
    expect(markup).toContain("Par de defesa excede o limite de 2x NP.");
  });
});

function setSheetContext({
  advantages = [],
  skills = [],
  report = buildReport({ advantages }),
}: {
  advantages?: AdvantageInstance[];
  skills?: Skill[];
  report?: CharacterBuildReport;
}) {
  sheetContextRef.current = {
    state: {
      identity: {} as CharacterSheetState["identity"],
      attributes: [],
      skills,
      powers: [],
      advantages,
      assets: [],
      status: { powerLevel: 10, extraPoints: 0 },
      defenses: emptyDefenses(),
      customDescriptors: [],
    },
    buildReport: report,
    updateAdvantages: vi.fn(),
    markFieldDirty: vi.fn(),
  } as Partial<CharacterSheetContextType>;
}

function buildReport({
  powerLevel = 10,
  extraPoints = 0,
  attributes = [],
  defenses = emptyDefenses(),
  skills = [],
  advantages = [],
  powers = [],
}: Partial<
  Parameters<typeof validateCharacterBuild>[0]
>): CharacterBuildReport {
  return validateCharacterBuild({
    powerLevel,
    extraPoints,
    attributes,
    defenses,
    skills,
    advantages,
    powers,
  });
}

function emptyDefenses() {
  return {
    aparar: 0,
    esquiva: 0,
    fortitude: 0,
    resistencia: 0,
    vontade: 0,
  };
}
