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

function makeEffect(action: ActionType): Effect {
  return {
    id: "effect-1",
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
    appliesTo: ["effect-1"],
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
});
