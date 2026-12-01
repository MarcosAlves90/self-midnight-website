import { describe, expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import {
  COMMON_EXTRAS,
  COMMON_FLAWS,
  EFFECT_SPECIFIC_EXTRAS,
  EFFECT_SPECIFIC_FLAWS,
} from "@/lib/powers/modifiers";

// Catalog identifiers only: inclusion does not certify arbitrary effect/modifier combinations.
import inventory from "./verified-power-catalog-inventory.fixture.json";

describe("verified power catalog inventory", () => {
  it("labels every current sheet effect in the model inventory", () => {
    const indexed = new Set(inventory.effectIds);
    expect(EFFECTS.filter((effect) => !indexed.has(effect.id)).map((effect) => effect.id)).toEqual([]);
  });

  it("labels every current modifier without implying all combinations run", () => {
    const indexed = new Set(inventory.modifierIds);
    const catalog = new Set([
      ...COMMON_EXTRAS, ...COMMON_FLAWS, ...EFFECT_SPECIFIC_EXTRAS, ...EFFECT_SPECIFIC_FLAWS,
    ].map(({ id }) => id));
    expect([...catalog].filter((id) => !indexed.has(id))).toEqual([]);
  });
});
