import { describe, expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import {
  calculatePowerCostDomain,
  getEnhancedTraitCostBreakdown,
} from "./power-cost";
import {
  ENHANCED_TRAIT_ID,
  readEnhancedBuildRows,
  type EnhancedBuildRow,
} from "./enhanced-trait-build";
import type { ModifierInstance } from "./types";

const effect = EFFECTS.find(({ id }) => id === ENHANCED_TRAIT_ID)!;
const row = (
  traitId: string,
  rank: number,
  reductions: EnhancedBuildRow["reductions"] = [],
): EnhancedBuildRow => ({ traitId, rank, reductions });
const options = (...enhancedTraitRows: EnhancedBuildRow[]) => ({
  enhancedTraitRows,
});
const cost = (rows: EnhancedBuildRow[], modifiers: ModifierInstance[] = []) =>
  calculatePowerCostDomain([effect], modifiers, {
    [effect.id]: options(...rows),
  });
const limited: ModifierInstance = {
  id: "limited",
  modifierId: "limitado",
  modifier: {
    id: "limitado",
    name: "Limitado",
    type: "falha",
    costPerRank: -1,
    description: "",
  },
  customDescription: "À noite",
};

describe("Enhanced and Reduced Trait pricing", () => {
  it("prices different categories independently", () => {
    expect(
      cost([
        row("FOR", 2),
        row("VIG", 1),
        row("INTIMIDACAO", 6),
        row("sorte", 1),
        row("VONTADE", 2),
      ]),
    ).toBe(12);
  });

  it("applies rank-based modifiers before a fixed linked loss", () => {
    const config = options(row("FOR", 3, [{ traitId: "VIG", rank: 1 }]));
    expect(getEnhancedTraitCostBreakdown(effect, config, [limited])).toEqual([
      {
        traitId: "FOR",
        scopeKey: "FOR",
        label: "Força",
        gross: 3,
        flat: 0,
        discount: 2,
        total: 1,
      },
    ]);
    expect(cost(config.enhancedTraitRows)).toBe(4);
  });

  it("respects fractional progression and partial modifiers", () => {
    expect(cost([row("FOR", 3), row("INTIMIDACAO", 6)], [limited])).toBe(5);
    const scoped = { ...limited, options: { enhancedTraitId: "FOR", rank: 2 } };
    expect(cost([row("FOR", 3), row("INTIMIDACAO", 6)], [scoped])).toBe(7);
  });

  it("floors the linked enhancement without credit or duplicate losses", () => {
    expect(
      cost([row("FOR", 1, [{ traitId: "VONTADE", rank: 8 }]), row("VIG", 2)]),
    ).toBe(5);
    expect(
      readEnhancedBuildRows(
        options(
          row("FOR", 1, [{ traitId: "VONTADE", rank: 2 }]),
          row("VIG", 1, [{ traitId: "VONTADE", rank: 2 }]),
        ),
      ),
    ).toBeUndefined();
    expect(
      readEnhancedBuildRows(
        options(row("FOR", 1, [{ traitId: "VIG", rank: 2 }]), row("VIG", 1)),
      ),
    ).toBeUndefined();
    expect(
      cost([
        row("VIG", 3, [
          { traitId: "VONTADE", rank: 2 },
          { traitId: "FURTIVIDADE", rank: 2 },
        ]),
      ]),
    ).toBe(3);
  });

  it("requires a specialty when appropriate and respects unranked advantages", () => {
    expect(
      readEnhancedBuildRows(options(row("esforco_supremo", 1))),
    ).toBeUndefined();
    expect(
      readEnhancedBuildRows(
        options({ ...row("esforco_supremo", 1), specialty: "Atletismo" }),
      ),
    ).toHaveLength(1);
    expect(
      readEnhancedBuildRows(options(row("ataque_acurado", 2))),
    ).toBeUndefined();
  });

  it("preserves legacy pricing when the old data does not identify a loss", () => {
    const legacy = {
      id: "old",
      modifierId: "caracteristica-diminuida",
      modifier: {
        id: "caracteristica-diminuida",
        name: "Reduced Trait",
        type: "falha" as const,
        costPerRank: -1,
        isFlat: true,
        description: "",
      },
    };
    expect(
      calculatePowerCostDomain([effect], [legacy], {
        [effect.id]: { rank: 3, ppCost: 2, sub: "FOR" },
      }),
    ).toBe(5);
  });
});

it("prices independent specialties of the same advantage and scopes a modifier to one row", () => {
  const acrobatics = {
    ...row("esforco_supremo", 1),
    id: "acrobatics",
    specialty: "Acrobacia",
  };
  const fortitude = {
    ...row("esforco_supremo", 1),
    id: "fortitude",
    specialty: "Fortitude",
  };
  const traits = [acrobatics, fortitude];
  const scoped: ModifierInstance = {
    id: "extra",
    modifierId: "extra",
    modifier: {
      id: "extra",
      name: "Extra",
      type: "extra",
      description: "",
      costPerRank: 1,
    },
    options: { enhancedTraitId: "row:fortitude", rank: 1 },
  };
  expect(
    readEnhancedBuildRows(JSON.parse(JSON.stringify(options(...traits)))),
  ).toEqual(traits);
  expect(cost(traits, [scoped])).toBe(3);
  expect(
    readEnhancedBuildRows(options({ ...acrobatics, rank: 2 })),
  ).toBeUndefined();
  expect(
    readEnhancedBuildRows(
      options(acrobatics, { ...fortitude, specialty: " acrobácia " }),
    ),
  ).toBeUndefined();
  for (const traitId of ["maestria_em_pericia", "segunda_chance"]) {
    expect(
      cost([
        { ...acrobatics, traitId },
        { ...fortitude, traitId },
      ]),
    ).toBe(2);
  }
});
