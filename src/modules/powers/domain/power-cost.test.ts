import { describe, expect, it } from "vitest";

import type {
  ActionType,
  Effect,
  EffectOptions,
  Modifier,
  ModifierInstance,
  Power,
} from "./types";
import {
  calculateArrayMemberBudget,
  calculatePowerCostDomain,
  calculatePowerTotalCostDomain,
  getRankedEffectCostBreakdown,
} from "./power-cost";

const reactionModifier = {
  id: "reacao",
  name: "Reação",
  type: "extra",
  costPerRank: 1,
  description: "Muda a ação do efeito para reação.",
} satisfies Modifier;

const normalModifier = {
  id: "multiataque",
  name: "Multiataque",
  type: "extra",
  costPerRank: 1,
  description: "Atinge múltiplos alvos.",
} satisfies Modifier;

const effortlessModifier = {
  id: "sem-esforco",
  name: "Sem Esforço",
  type: "extra",
  costPerRank: 1,
  appliesTo: ["nulificar"],
  description: "Retry de Nulificar sem Esforço Extra.",
} satisfies Modifier;

const persistentModifier = {
  id: "persistente",
  name: "Persistente",
  type: "extra",
  costPerRank: 1,
  isFlat: true,
  appliesTo: ["cura", "regeneracao"],
  pricingByEffect: {
    cura: { costPerRank: 1, isFlat: true },
    regeneracao: { costPerRank: 1, isFlat: false, rankBasis: "effect" },
  },
  description: "Cura e Regeneração podem remover Incurável.",
} satisfies Modifier;

function makeEffect(action: ActionType, id = "effect-1"): Effect {
  return {
    id,
    name: "Efeito",
    baseCost: 1,
    description: "Efeito de teste.",
    category: "ataque",
    action,
    range: "perto",
    duration: "instantaneo",
  };
}

function makeInstance(
  modifier: Modifier,
  options?: Record<string, unknown>,
): ModifierInstance {
  return {
    id: `${modifier.id}-1`,
    modifierId: modifier.id,
    modifier,
    appliesTo: modifier.appliesTo,
    options,
  };
}

function calculate(
  effect: Effect,
  modifier: Modifier,
  effectOptions: EffectOptions = {},
  modifierOptions?: Record<string, unknown>,
): number {
  return calculatePowerCostDomain(
    [effect],
    [makeInstance(modifier, modifierOptions)],
    { [effect.id]: effectOptions },
    4,
  );
}

describe("power cost", () => {
  it("charges three points per rank when Reaction changes a standard action", () => {
    expect(
      calculate(makeEffect("padrao"), reactionModifier, {}, { rank: 2 }),
    ).toBe(10);
  });

  it("charges one point per rank when Reaction changes a free action", () => {
    expect(
      calculate(makeEffect("livre"), reactionModifier, {}, { rank: 2 }),
    ).toBe(6);
  });

  it("uses the effective action override from effect options", () => {
    expect(
      calculate(
        makeEffect("padrao"),
        reactionModifier,
        { action: "livre" },
        { rank: 2 },
      ),
    ).toBe(6);
  });

  it("preserves an explicit per-rank cost override", () => {
    expect(
      calculate(
        makeEffect("padrao"),
        reactionModifier,
        {},
        { rank: 2, costPerRank: 2 },
      ),
    ).toBe(8);
  });

  it("keeps the catalog cost for modifiers other than Reaction", () => {
    expect(
      calculate(makeEffect("padrao"), normalModifier, {}, { rank: 2 }),
    ).toBe(6);
  });

  it("charges Effortless one point per rank when scoped to Nullify", () => {
    expect(
      calculate(
        makeEffect("padrao", "nulificar"),
        effortlessModifier,
        {},
        { rank: 2 },
      ),
    ).toBe(6);
  });

  it("charges Persistent flat for Cure and by effect rank for Regeneration", () => {
    const cure = { ...makeEffect("padrao", "cura"), baseCost: 2 };
    expect(
      calculatePowerCostDomain(
        [cure],
        [makeInstance(persistentModifier)],
        { cura: { rank: 5 } },
        1,
      ),
    ).toBe(11);

    const regeneration = { ...makeEffect("nenhuma", "regeneracao") };
    expect(
      calculatePowerCostDomain(
        [regeneration],
        [makeInstance(persistentModifier)],
        { regeneracao: { rank: 5 } },
        1,
      ),
    ).toBe(10);
  });
});

describe("Removable power point pricing", () => {
  const removable = {
    id: "removivel",
    name: "Removível",
    type: "falha",
    isFlat: true,
    costPerRank: -1,
    description: "",
  } satisfies Modifier;
  const first = makeEffect("padrao", "first");
  const second = makeEffect("livre", "second");

  it.each([
    [1, 1],
    [5, 4],
    [6, 4],
    [98, 78],
  ])("calculates rank %s as %s PP (Handbook p.201)", (rank, cost) => {
    expect(
      calculatePowerCostDomain([first], [makeInstance(removable)], {}, rank),
    ).toBe(cost);
  });

  it("Q03: a normal Indestructible Removable power at 5 gross PP costs 5 net PP", () => {
    expect(calculatePowerCostDomain([first], [], {}, 5)).toBe(5);
    expect(
      calculatePowerCostDomain([first], [makeInstance(removable)], {}, 5),
    ).toBe(4);
    expect(
      calculatePowerCostDomain(
        [first],
        [makeInstance(removable, { indestructible: true })],
        {},
        5,
      ),
    ).toBe(5);
  });

  it("counts all effects and other modifiers before the whole-power discount", () => {
    const flaw = makeInstance(removable, {
      removableMode: "easy",
      indestructible: true,
      costPerRank: -999,
    });
    const extra = makeInstance(normalModifier, { rank: 1 });
    // Two 4-PP effects + two extra points = 10 gross; easy discounts 4 less 1.
    expect(
      calculatePowerCostDomain([first, second], [flaw, extra], {}, 4),
    ).toBe(7);
    expect(
      calculatePowerCostDomain(
        [first],
        [makeInstance(removable, { indestructible: true })],
        {},
        3,
      ),
    ).toBe(3);
  });

  it("counts every array fee before applying the flaw once", () => {
    const base: Power = {
      id: "primary",
      name: "Primary",
      rank: 6,
      effects: [first],
      descriptors: [],
      modifiers: [makeInstance(removable)],
    };
    const dynamic = makeInstance({
      ...normalModifier,
      id: "efeito-alternativo-dinamico",
    });
    const member: Power = {
      ...base,
      id: "alternate",
      modifiers: [dynamic],
    };
    expect(calculatePowerTotalCostDomain(base)).toBe(4);
    expect(
      calculatePowerTotalCostDomain({ ...base, alternatives: [member] }),
    ).toBe(6);
    expect(
      calculatePowerTotalCostDomain({
        ...base,
        modifiers: [...base.modifiers, dynamic],
        alternatives: [member],
      }),
    ).toBe(7);
  });

  it.each([
    ["normal", false, 16],
    ["easy", false, 11],
    ["easy", true, 12],
  ])(
    "prices the canonical whole array with mode %s and Indestructible %s",
    (removableMode, indestructible, cost) => {
      const base: Power = {
        id: "base",
        name: "Utility belt",
        rank: 20,
        effects: [first],
        descriptors: [],
        modifiers: [makeInstance(removable, { removableMode, indestructible })],
      };
      const alternate = { ...base, id: "alt", modifiers: [] };
      expect(
        calculatePowerTotalCostDomain({ ...base, alternatives: [alternate] }),
      ).toBe(cost);
      expect(
        calculateArrayMemberBudget(base.effects, base.modifiers, {}, 20),
      ).toBe(20);
    },
  );

  it("does not apply a member flaw or expand a targeted legacy flaw to the whole array", () => {
    const flaw = makeInstance(removable);
    const base: Power = {
      id: "base",
      name: "Base",
      rank: 6,
      effects: [first],
      modifiers: [],
      descriptors: [],
    };
    const alt = { ...base, id: "alt", modifiers: [flaw] };
    for (const modifiers of [
      [],
      [{ ...flaw, appliesTo: [first.id] }],
      [flaw, flaw],
    ]) {
      expect(
        calculatePowerTotalCostDomain({
          ...base,
          modifiers,
          alternatives: [alt],
        }),
      ).toBe(7);
    }
  });

  it("supports only unambiguous legacy target scope, no guessed discount or duplicates", () => {
    const targeted = { ...makeInstance(removable), appliesTo: [first.id] };
    expect(calculatePowerCostDomain([first], [targeted], {}, 11)).toBe(8);
    expect(calculatePowerCostDomain([first, second], [targeted], {}, 11)).toBe(
      22,
    );
    expect(
      calculatePowerCostDomain([first], [targeted, targeted], {}, 11),
    ).toBe(11);
    expect(
      calculatePowerCostDomain(
        [first],
        [makeInstance(removable, { removableMode: "invented" })],
        {},
        11,
      ),
    ).toBe(11);
    expect(calculatePowerCostDomain([first], [targeted], {}, 11, false)).toBe(
      11,
    );
  });
});

describe("fractional effect costs", () => {
  it.each([
    [1, 0, 6],
    [1, -1, 3],
    [1, -2, 2],
    [2, -1, 6],
    [2, -2, 3],
    [3, -2, 6],
    [3, -3, 3],
  ])("base %i, net %i, rank 6 costs %i PP", (baseCost, delta, expected) => {
    const effect = { ...makeEffect("nenhuma", "protecao"), baseCost };
    const modifier = makeInstance(
      { id: "limitado", name: "Limitado", type: "falha", costPerRank: delta, description: "" },
      { rank: 6 },
    );
    expect(calculatePowerCostDomain([effect], delta === 0 ? [] : [modifier], {}, 6)).toBe(expected);
  });
});

const limited = { id: "limitado", type: "falha", name: "Limitado", costPerRank: -1, description: "" } satisfies Modifier;
const protection = makeEffect("nenhuma", "protecao");
describe("fractional rank bands", () => {
  it("coalesces overlapping modifiers by covered rank and rounds once per effect", () => {
    const modifiers = [makeInstance(limited, { rank: 3 }), makeInstance(limited, { rank: 2 })];
    expect(getRankedEffectCostBreakdown(protection, {}, modifiers, 4)).toEqual({
      bands: [
        { ranks: 2, points: 1, ranksPerPoint: 3 },
        { ranks: 1, points: 1, ranksPerPoint: 2 },
        { ranks: 1, points: 1, ranksPerPoint: 1 },
      ],
      total: 3,
    });
  });

  it("adds net offsets before pricing shared and separate bands", () => {
    const modifiers = [makeInstance(limited, { rank: 5 }), makeInstance(normalModifier, { rank: 2 })];
    expect(getRankedEffectCostBreakdown(protection, {}, modifiers, 5)).toMatchObject({
      bands: [{ ranks: 2, points: 1, ranksPerPoint: 1 }, { ranks: 3, points: 1, ranksPerPoint: 2 }],
      total: 4,
    });
  });

  it("adds flat modifiers after rank rounding and retains the current cost floors", () => {
    const flat = makeInstance({ ...limited, id: "flat", isFlat: true, costPerRank: -2 });
    expect(calculatePowerCostDomain([protection], [makeInstance(limited, { rank: 5 }), flat], {}, 5)).toBe(1);
    expect(calculatePowerCostDomain([protection], [makeInstance(limited, { rank: 6 }), { ...flat, options: { costPerRank: 2 } }], {}, 6)).toBe(5);
    expect(getRankedEffectCostBreakdown(protection, {}, [makeInstance(limited, { rank: 18, costPerRank: -8 })], 18))
      .toEqual({ bands: [{ ranks: 18, points: 1, ranksPerPoint: 9 }], total: 2 });
  });

  it("adds 1/6, 1/3 and 1/2 exactly before the single rounding", () => {
    const modifiers = [makeInstance(limited, { rank: 1, costPerRank: -3 }), makeInstance(limited, { rank: 2 }), makeInstance(limited, { rank: 3 })];
    expect(getRankedEffectCostBreakdown(protection, {}, modifiers, 3).total).toBe(1);
  });

  it("does not change the legacy encoded base ratio", () => {
    expect(getRankedEffectCostBreakdown(protection, { ppCost: 0, rank: 5 }, [], 1))
      .toEqual({ bands: [{ ranks: 5, points: 1, ranksPerPoint: 2 }], total: 3 });
  });
});
