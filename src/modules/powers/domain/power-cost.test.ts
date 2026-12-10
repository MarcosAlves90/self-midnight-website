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
