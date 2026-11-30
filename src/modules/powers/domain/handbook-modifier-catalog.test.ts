import { describe, expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import {
  COMMON_EXTRAS, COMMON_FLAWS, EFFECT_SPECIFIC_EXTRAS, EFFECT_SPECIFIC_FLAWS,
} from "@/lib/powers/modifiers";
import { HANDBOOK_MODIFIER_INDEX, getHandbookModifierDefinition } from "./handbook-modifier-catalog";

describe("Handbook modifier inventory", () => {
  it("tracks every built-in ID and does not conflate the editor's configured scope with universal legality", () => {
    const ids = new Set([...COMMON_EXTRAS, ...COMMON_FLAWS, ...EFFECT_SPECIFIC_EXTRAS, ...EFFECT_SPECIFIC_FLAWS].map(({ id }) => id));
    expect(new Set(HANDBOOK_MODIFIER_INDEX.map(({ id }) => id))).toEqual(ids);
    expect(HANDBOOK_MODIFIER_INDEX.every(({ bookSection }) => bookSection.length > 0)).toBe(true);
    expect(getHandbookModifierDefinition("independente")?.appliesTo).toEqual(["ilusao"]);
  });

  it("distinguishes exact printed references and supported execution from editor-only metadata", () => {
    expect(HANDBOOK_MODIFIER_INDEX).toContainEqual(expect.objectContaining({
      id: "penetrante", bookSection: "Extras, p. 195",
      runtime: [{ effect: "dano", surface: expect.any(String) }],
    }));
    expect(HANDBOOK_MODIFIER_INDEX).toContainEqual(expect.objectContaining({
      id: "condicional", bookSection: "Extras, p. 196", runtime: [],
    }));
    expect(HANDBOOK_MODIFIER_INDEX).toContainEqual(expect.objectContaining({
      id: "ativacao", bookSection: "Flaws, p. 197",
    }));
  });

  it("requires every scoped modifier and pricing override to point to a real effect ID", () => {
    const effects = new Set(EFFECTS.map(({ id }) => id));
    const dangling = HANDBOOK_MODIFIER_INDEX.flatMap(({ id, editorScope, runtime }) => {
      const known = getHandbookModifierDefinition(id)!;
      const targets = editorScope === "common" ? [] : editorScope;
      return [...targets, ...Object.keys(known.pricingByEffect ?? {}), ...runtime.map(({ effect }) => effect)]
        .filter((effect) => !effects.has(effect)).map((effect) => [id, effect]);
    });
    expect(dangling).toEqual([]);
  });
});
