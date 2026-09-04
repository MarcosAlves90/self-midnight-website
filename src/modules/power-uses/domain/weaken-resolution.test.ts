import { describe, expect, it } from "vitest";

import type { Effect, ModifierInstance, Power } from "../../powers";
import { getWeakenEffectiveRank } from "./weaken-resolution";

const effect: Effect = {
  id: "enfraquecer",
  name: "Enfraquecer",
  baseCost: 1,
  description: "Reduz uma característica",
  category: "ataque",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const affectsInsubstantial = (): ModifierInstance => ({
  id: "afeta-intangivel-1",
  modifierId: "afeta-intangivel",
  modifier: {
    id: "afeta-intangivel",
    name: "Afeta Intangível",
    type: "extra",
    costPerRank: 1,
    isFlat: true,
    description: "Funciona contra alvos intangíveis.",
  },
});

function power(modifiers: ModifierInstance[] = []): Power {
  return {
    id: "power-weaken-1",
    name: "Dreno de força",
    effects: [effect],
    rank: 5,
    descriptors: [],
    modifiers,
  };
}

describe("getWeakenEffectiveRank", () => {
  it("keeps the normal rank for corporeal targets", () => {
    expect(getWeakenEffectiveRank(power(), "enfraquecer", 5, false)).toBe(5);
  });

  it("requires Affects Insubstantial for an insubstantial target", () => {
    expect(() =>
      getWeakenEffectiveRank(power(), "enfraquecer", 5, true),
    ).toThrow("weaken insubstantial target requires afeta-intangivel");
  });

  it("rounds one Affects Insubstantial application down to half rank", () => {
    expect(
      getWeakenEffectiveRank(
        power([affectsInsubstantial()]),
        "enfraquecer",
        5,
        true,
      ),
    ).toBe(2);
  });

  it("uses full rank with two Affects Insubstantial applications", () => {
    expect(
      getWeakenEffectiveRank(
        power([
          affectsInsubstantial(),
          { ...affectsInsubstantial(), id: "afeta-intangivel-2" },
        ]),
        "enfraquecer",
        5,
        true,
      ),
    ).toBe(5);
  });

  it("rejects more than two applications for an insubstantial target", () => {
    expect(() =>
      getWeakenEffectiveRank(
        power([
          affectsInsubstantial(),
          { ...affectsInsubstantial(), id: "afeta-intangivel-2" },
          { ...affectsInsubstantial(), id: "afeta-intangivel-3" },
        ]),
        "enfraquecer",
        5,
        true,
      ),
    ).toThrow(
      "weaken insubstantial target requires one or two afeta-intangivel applications",
    );
  });

  it("does not use an Affects Insubstantial modifier restricted to another effect", () => {
    expect(() =>
      getWeakenEffectiveRank(
        power([
          {
            ...affectsInsubstantial(),
            modifier: {
              ...affectsInsubstantial().modifier,
              appliesTo: ["dano"],
            },
          },
        ]),
        "enfraquecer",
        5,
        true,
      ),
    ).toThrow("weaken insubstantial target requires afeta-intangivel");
  });
});
