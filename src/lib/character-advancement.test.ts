import { expect, it } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import { INITIAL_ATTRIBUTES } from "@/lib/character/attributes";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { advanceCharacterSheet, validateAdvancementLines } from "./character-advancement";
function sheet(points: number): CharacterDocument {
  return {
    id: "hero", userId: "owner", version: 1, createdAt: new Date(), updatedAt: new Date(),
    identity: {} as CharacterDocument["identity"],
    awardedPowerPoints: points, status: { powerLevel: 10, extraPoints: 0 },
    attributes: structuredClone(INITIAL_ATTRIBUTES), skills: structuredClone(INITIAL_SKILLS),
    powers: [], advantages: [], customDescriptors: [],
  };
}
it("prices a +1 ability at two points and persists a bounded earned remainder", () => {
  const original = sheet(4);
  const result = advanceCharacterSheet(original, [{ kind: "ability", id: "FOR", ranks: 1 }], 1);
  expect(result).toMatchObject({ cost: 2, availableAfter: 1, spentAfter: 3 });
  expect(result.sheet.attributes.find(({ id }) => id === "FOR")?.value).toBe(1);
  expect(original.attributes.find(({ id }) => id === "FOR")?.value).toBe(0);
});
it("rejects spending unearned points and cap violations without changing the sheet", () => {
  const original = sheet(1);
  expect(() => advanceCharacterSheet(original, [{ kind: "ability", id: "FOR", ranks: 1 }], 0)).toThrow(/insuficientes/);
  const plentiful = sheet(60);
  expect(() => advanceCharacterSheet(plentiful, [{ kind: "defense", id: "fortitude", ranks: 21 }], 0)).toThrow(/defenses/);
  expect(plentiful.defenses).toBeUndefined();
});
it("rejects supplied cost and duplicate characteristics", () => {
  const line = { kind: "skill", id: "ATLETISMO", ranks: 1 };
  expect(() => validateAdvancementLines([{ ...line, cost: 0 }])).toThrow();
  expect(() => validateAdvancementLines([line, line])).toThrow();
  expect(validateAdvancementLines([line])).toEqual([line]);
});
