import { describe, expect, it } from "vitest";

import type {
  ActionType,
  Effect,
  EffectOptions,
  Modifier,
  ModifierInstance,
} from "./types";
import { calculatePowerCostDomain } from "./power-cost";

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
