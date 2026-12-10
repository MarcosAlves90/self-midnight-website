import { afterEach, describe, expect, it, vi } from "vitest";
import { validateCharacterBuild } from "@/modules/character-build";
import { createCharacterDefenseTarget } from "@/modules/combat-resolution/domain/create-character-defense-target";
import { createCharacterSavingThrowModifier } from "@/modules/combat-resolution/domain/create-character-saving-throw-modifier";
import { assertManualDefenseBonusWrite, isDefenseManualBonuses, manualDefenseBonusWritesEnabled, parseManualDefenseBonus } from "./manual-bonuses";
import { projectCharacterDefenses } from "./project-character-defenses";
import { projectCharacterToughness } from "./project-character-toughness";
import { CHARACTER_DEFENSE_IDS, type CharacterDefenseValues } from "./types";
import type { Power } from "@/modules/powers/domain/types";

const attributes = [{ id: "LUT", value: 4 }, { id: "AGI", value: 5 }, { id: "VIG", value: 5 }, { id: "PRO", value: 2 }];
const defenses = { aparar: 1, esquiva: 1, fortitude: 1, resistencia: 2, vontade: 1 };
const base = { attributes, defenses };

describe("manual defense bonuses", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("blocks hosted bonus writes until explicitly released without blocking older sheets or explicit clears", () => {
    vi.stubEnv("NEXT_PUBLIC_MANUAL_DEFENSE_BONUSES_ENABLED", undefined);
    expect(manualDefenseBonusWritesEnabled()).toBe(false);
    expect(() => assertManualDefenseBonusWrite(undefined)).not.toThrow();
    expect(() => assertManualDefenseBonusWrite({})).not.toThrow();
    expect(() => assertManualDefenseBonusWrite({ resistencia: 2 })).toThrow(/não está disponível/);
    vi.stubEnv("NEXT_PUBLIC_MANUAL_DEFENSE_BONUSES_ENABLED", "true");
    expect(manualDefenseBonusWritesEnabled()).toBe(true);
    expect(() => assertManualDefenseBonusWrite({ resistencia: -2 })).not.toThrow();
    expect(() => assertManualDefenseBonusWrite({ resistencia: 2.5 })).toThrow(/inválido/);
  });
  it.each([
    ["", 0], [" +2", 2], ["-2", -2], ["-0", 0], ["9999", 9999],
    ["-", undefined], ["2e2", undefined], ["2.0", undefined], ["2,0", undefined],
    ["10000", undefined], ["-10000", undefined], ["9007199254740992", undefined],
  ])("parses %j without coercion", (input, expected) => {
    expect(parseManualDefenseBonus(input)).toBe(expected);
  });

  it.each([[], null, new Date(0), Object.create({ vontade: 2 }), { vontade: "-2" }, { vigor: 1 }, { aparar: 1.5 }, { resistencia: 10000 }])(
    "rejects malformed stored map %j",
    (input) => expect(isDefenseManualBonuses(input)).toBe(false),
  );

  it.each(CHARACTER_DEFENSE_IDS)("keeps %s purchased and applies the signed adjustment once", (id) => {
    const initial = projectCharacterDefenses(base);
    for (const bonus of [2, -2]) {
      const adjusted = projectCharacterDefenses({ ...base, defenses: { ...defenses, manualBonuses: { [id]: bonus } } });
      expect(adjusted[id]).toMatchObject({ invested: defenses[id], manualBonus: bonus, total: initial[id].total + bonus });
      for (const other of CHARACTER_DEFENSE_IDS.filter((key) => key !== id)) expect(adjusted[other]).toEqual(initial[other]);
    }
  });

  it("uses the same adjustment in the target and projected saving throw without bypassing conditions", () => {
    const protection: Power = {
      id: "armor", name: "Armor", rank: 2, descriptors: [], modifiers: [],
      effects: [{ id: "protecao", name: "Proteção", baseCost: 1, description: "", category: "defesa",
        action: "nenhuma", range: "pessoal", duration: "permanente" }],
    };
    const character = { ...base, powers: [protection], defenses: {
      ...defenses, resistencia: 0, manualBonuses: { esquiva: 3, resistencia: 2 },
    } };
    expect(projectCharacterToughness({ ...character, defenses: { ...character.defenses, manualBonuses: {} } }).total).toBe(7);
    expect(projectCharacterToughness({ ...character, defenses: { ...character.defenses, manualBonuses: { resistencia: -2 } } }).total).toBe(5);
    expect(projectCharacterDefenses({ ...character, encounterVulnerable: true }).esquiva.total).toBe(5);
    expect(projectCharacterDefenses({ ...character, encounterDefenseless: true }).esquiva.total).toBe(0);
    expect(projectCharacterToughness(character).total).toBe(9);
    expect(projectCharacterToughness({ ...character, encounterDefenseless: true }).total).toBe(9);
    expect(createCharacterDefenseTarget({ character, defense: "esquiva" }).value).toBe(19);
    expect(createCharacterSavingThrowModifier({ character, save: "resistencia" }).value).toBe(9);
  });

  it("retains the NP pair checks and does not charge points", () => {
    const validate = (map: CharacterDefenseValues) => validateCharacterBuild({
      powerLevel: 6, extraPoints: 0, attributes, defenses: map, skills: [], advantages: [], powers: [],
    });
    const before = validate(defenses);
    const after = validate({ ...defenses, manualBonuses: { aparar: 2 } });
    expect(after.budget).toEqual(before.budget);
    expect(after.violations.filter((entry) => entry.code === "defense.pair-limit")).toContainEqual(
      expect.objectContaining({ path: "defenses.aparar+resistencia", actual: 14, limit: 12 }),
    );
    expect(before.violations.some((entry) => entry.path === "defenses.aparar+resistencia")).toBe(false);
  });
});
