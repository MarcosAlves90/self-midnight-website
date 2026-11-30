import { describe, expect, it } from "vitest";
import { hasMatchedFavoredFoe, parseFavoredFoeFocus } from "./favored-foe";

describe("Favored Foe classification", () => {
  it("rejects categories that are broad, not exact records, or undeclared", () => {
    for (const label of ["Humanos", "  Vilões   ", "everyone", "human", "??", "  "])
      expect(parseFavoredFoeFocus({ category: "custom", label })).toBeUndefined();
    expect(parseFavoredFoeFocus({ category: "mutant", bonus: 4 })).toBeUndefined();
    expect(parseFavoredFoeFocus({ category: "constructor" })).toBeUndefined();
    expect(hasMatchedFavoredFoe([{ id: "fav", advantageId: "inimigo_favorito", ranks: 1, notes: "animal" }],
      { category: "animal" })).toBe(false);
  });
});
