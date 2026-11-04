import { describe, expect, it } from "vitest";

import type { Modifier } from "../domain/types";
import { filterModifiersForEffectAction } from "./modifier-filter";

const reaction = {
  id: "reacao",
  name: "Reação",
  type: "extra",
  costPerRank: 1,
  description: "Muda a ação para reação.",
} satisfies Modifier;

const multiattack = {
  id: "multiataque",
  name: "Multiataque",
  type: "extra",
  costPerRank: 1,
  description: "Atinge vários alvos.",
} satisfies Modifier;

describe("modifier filter", () => {
  it("hides only Reaction for actions that cannot be converted", () => {
    const modifiers = [reaction, multiattack];

    expect(filterModifiersForEffectAction(modifiers, "movimento")).toEqual([
      multiattack,
    ]);
    expect(filterModifiersForEffectAction(modifiers, "nenhuma")).toEqual([
      multiattack,
    ]);
  });

  it("keeps the catalog intact for standard and free actions", () => {
    const modifiers = [reaction, multiattack];

    expect(filterModifiersForEffectAction(modifiers, "padrao")).toBe(modifiers);
    expect(filterModifiersForEffectAction(modifiers, "livre")).toBe(modifiers);
  });
});
