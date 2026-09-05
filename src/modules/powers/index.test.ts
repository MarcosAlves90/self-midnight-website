import { describe, expect, it } from "vitest";

import { getPowerEffectProfile, matchesPowerDescriptors } from ".";

describe("powers public API", () => {
  it("exposes the effective effect profile", () => {
    const result = getPowerEffectProfile(
      {
        id: "power-1",
        name: "Poder",
        effects: [
          {
            id: "effect-1",
            name: "Efeito",
            baseCost: 1,
            description: "Teste",
            category: "geral",
            action: "padrao",
            range: "perto",
            duration: "instantaneo",
          },
        ],
        rank: 4,
        descriptors: [],
        modifiers: [],
      },
      "effect-1",
    );

    expect(result).toMatchObject({
      effectId: "effect-1",
      rank: 4,
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
    });
  });

  it("exposes descriptor compatibility for effect interactions", () => {
    expect(matchesPowerDescriptors(["energia"], [" ENERGÍA "])).toBe(true);
    expect(matchesPowerDescriptors(["energia"], ["magia"])).toBe(false);
  });
});
