import { describe, expect, it } from "vitest";

import { EFFECT_SPECIFIC_FLAWS } from "./modifiers";

describe("power modifier catalog", () => {
  it("exposes Empático as a Cure-specific flaw", () => {
    expect(EFFECT_SPECIFIC_FLAWS).toContainEqual({
      id: "empatico",
      name: "Empático",
      type: "falha",
      costPerRank: -1,
      appliesTo: ["cura"],
      description: expect.any(String),
    });
  });
});
