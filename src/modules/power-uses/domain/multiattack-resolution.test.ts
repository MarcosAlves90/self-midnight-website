import { describe, expect, it } from "vitest";

import type { ModifierInstance, Power } from "../../powers";
import { getMultiattackResistanceBonus } from "./multiattack-resolution";

const multiattack = {
  id: "multiataque",
  name: "Multiataque",
  type: "extra" as const,
  costPerRank: 1,
  description: "Permite múltiplos ataques.",
};

const power: Power = {
  id: "power-1",
  name: "Rajada",
  effects: [
    {
      id: "dano",
      name: "Dano",
      baseCost: 1,
      description: "Dano físico",
      category: "ataque",
      action: "padrao",
      range: "distancia",
      duration: "instantaneo",
    },
  ],
  rank: 5,
  descriptors: [],
  modifiers: [],
};

function modifier(appliesTo?: readonly string[]): ModifierInstance {
  return {
    id: "multiataque-1",
    modifierId: "multiataque",
    modifier: multiattack,
    ...(appliesTo === undefined ? {} : { appliesTo }),
  };
}

describe("multiattack resistance bonus", () => {
  it("returns no bonus without Multiattack", () => {
    expect(getMultiattackResistanceBonus(power, "dano", 3)).toBe(0);
  });

  it.each([
    [1, 0],
    [2, 2],
    [3, 5],
    [4, 5],
  ] as const)("maps degree %s to a +%s bonus", (degree, expected) => {
    const multiattackPower = { ...power, modifiers: [modifier()] };

    expect(
      getMultiattackResistanceBonus(multiattackPower, "dano", degree),
    ).toBe(expected);
  });

  it("ignores Multiattack scoped to another effect", () => {
    const multiattackPower = {
      ...power,
      modifiers: [modifier(["enfraquecer"])],
    };

    expect(getMultiattackResistanceBonus(multiattackPower, "dano", 3)).toBe(0);
  });
});
