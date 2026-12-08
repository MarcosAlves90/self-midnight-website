import { expect, it } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import { INITIAL_ATTRIBUTES } from "@/lib/character/attributes";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { projectCharacterToughness } from "@/modules/character-defense";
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

function defenseTradeOffSheet(dodge = 4): CharacterDocument {
  const original = sheet(12);
  const ranks: Record<string, number> = { AGI: 8, LUT: 10, VIG: 4 };
  original.attributes = original.attributes.map((attribute) => ({
    ...attribute, value: ranks[attribute.id] ?? attribute.value,
  }));
  original.defenses = { esquiva: dodge, aparar: 2, resistencia: 0, fortitude: 8, vontade: 8 };
  original.powers = [{
    id: "armor", name: "Armadura", rank: 2, modifiers: [], descriptors: [],
    effects: [{
      id: "protecao", name: "Proteção", baseCost: 1, description: "",
      category: "defesa", action: "nenhuma", range: "pessoal", duration: "permanente",
    }],
  }];
  original.advantages = [{ id: "roll", advantageId: "rolamento_defensivo", ranks: 2 }];
  return original;
}

it.each([
  [{ kind: "ability", id: "AGI", ranks: 1 }, "esquiva+resistencia"],
  [{ kind: "defense", id: "aparar", ranks: 1 }, "aparar+resistencia"],
  [{ kind: "defense", id: "vontade", ranks: 1 }, "fortitude+vontade"],
] as const)("rejects the projected defense pair over PL after %j", (line, pair) => {
  const original = defenseTradeOffSheet();
  const snapshot = structuredClone(original);
  expect(() => advanceCharacterSheet(original, [line], 0)).toThrow(
    `defenses.${pair}: total projetado 21 excede 2x NP (20).`,
  );
  expect(original).toEqual(snapshot);
});

it("accepts all projected defense pairs at exactly 2×PL, including Protection and Defensive Roll", () => {
  const original = defenseTradeOffSheet(3);
  const result = advanceCharacterSheet(original, [{ kind: "defense", id: "esquiva", ranks: 1 }], 3);
  expect(result).toMatchObject({ cost: 1, availableAfter: 8, spentAfter: 4 });
  const { defenses, total: toughness, protection, defensiveRoll } = projectCharacterToughness(result.sheet);
  expect({ protection, defensiveRoll, toughness }).toEqual({ protection: 2, defensiveRoll: 2, toughness: 8 });
  expect([
    defenses.esquiva.total + toughness,
    defenses.aparar.total + toughness,
    defenses.fortitude.total + defenses.vontade.total,
  ]).toEqual([20, 20, 20]);
});

it("uses the projected total even when a negative ability offsets purchased defenses", () => {
  const original = sheet(4);
  original.attributes = original.attributes.map((attribute) =>
    attribute.id === "AGI" ? { ...attribute, value: -1 } : attribute,
  );
  original.defenses = { esquiva: 20, aparar: 0, resistencia: 0, fortitude: 0, vontade: 0 };
  const result = advanceCharacterSheet(original, [{ kind: "defense", id: "esquiva", ranks: 1 }], 0);
  expect(result.cost).toBe(1);
  expect(result.sheet.defenses?.esquiva).toBe(21);
  expect(projectCharacterToughness(result.sheet).defenses.esquiva.total).toBe(20);
});

it("rejects a new direct Toughness purchase in request and domain while retaining legacy ranks", () => {
  const original = sheet(4);
  original.defenses = { esquiva: 1, aparar: 0, resistencia: 2, fortitude: 0, vontade: 0 };
  const purchase = { kind: "defense", id: "resistencia", ranks: 1 } as const;
  expect(() => validateAdvancementLines([purchase])).toThrow(/defenses\.resistencia/);
  expect(() => advanceCharacterSheet(original, [purchase], 0)).toThrow(/defenses\.resistencia/);
  const valid = advanceCharacterSheet(original, [{ kind: "ability", id: "VIG", ranks: 1 }], 0);
  expect(valid.cost).toBe(2);
  expect(valid.sheet.defenses?.resistencia).toBe(2);
  expect(original.defenses.resistencia).toBe(2);
});
