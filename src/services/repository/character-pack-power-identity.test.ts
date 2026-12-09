import { describe, expect, it } from "vitest";
import {
  exportCharacterPack,
  parseCharacterPack,
} from "@/lib/character-exchange";
import { EFFECTS, COMMON_EXTRAS, EFFECT_SPECIFIC_FLAWS } from "@/lib/powers";
import { projectCharacterToughness } from "@/modules/character-defense/domain/project-character-toughness";
import { listCharacterDamageAreaOptions } from "@/modules/encounter-session-state/application/execute-character-damage-area";
import { calculatePowerCostDomain } from "@/modules/powers/domain/power-cost";
import type { CharacterData, CharacterDocument } from "@/lib/types/character";
import type { Power } from "@/modules/powers/domain/types";
import { LocalCharacterRepository } from "./local-character-repo";

const effect = (id: string) => ({
  ...EFFECTS.find((entry) => entry.id === id)!,
});
const area = COMMON_EXTRAS.find((entry) => entry.id === "area")!;
const protection: Power = {
  id: "source-protection",
  name: "Shield",
  rank: 6,
  descriptors: [],
  effects: [effect("protecao")],
  modifiers: [],
};
const damage: Power = {
  id: "source-damage",
  name: "Pulse",
  rank: 8,
  descriptors: [],
  effects: [effect("dano")],
  effectOptions: { dano: { rank: 5 } },
  modifiers: [
    {
      id: "source-area",
      modifierId: "area",
      modifier: area,
      appliesTo: ["dano"],
      options: { areaShape: "burst" },
    },
  ],
};
const custom: Power = {
  id: "source-custom",
  name: "Custom",
  rank: 2,
  descriptors: [],
  effects: [{ ...effect("dano"), id: "homebrew" }],
  effectOptions: { homebrew: { rank: 3 } },
  modifiers: [
    {
      id: "source-homebrew-mod",
      modifierId: "homebrew-cost",
      appliesTo: ["homebrew"],
      modifier: {
        id: "homebrew-cost",
        name: "Custom pricing",
        type: "extra",
        costPerRank: 1,
        description: "",
        appliesTo: ["homebrew"],
        pricingByEffect: { homebrew: { costPerRank: 2, rankBasis: "effect" } },
      },
    },
  ],
};
const cost = (power: Power) =>
  calculatePowerCostDomain(
    power.effects,
    power.modifiers,
    power.effectOptions ?? {},
    power.rank,
  );

const data: CharacterData = {
  userId: "source",
  createdAt: new Date(),
  updatedAt: new Date(),
  version: 1,
  identity: {
    name: "Sample",
    heroName: "Sample",
    alternateIdentity: "",
    gender: "",
    age: "",
    height: "",
    weight: "",
    eyes: "",
    hair: "",
    groupAffiliation: "",
    baseOfOperations: "",
    powerOrigin: "",
    motivation: "",
    placeOfBirth: "",
    occupation: "",
    favoriteColor: "#1e3a8a",
    history: "",
    complications: [],
  },
  attributes: [],
  skills: [],
  powers: [protection, damage, custom],
  status: { powerLevel: 10, extraPoints: 0 },
  advantages: [
    {
      id: "crit",
      advantageId: "critico_aprimorado",
      ranks: 2,
      improvedCriticalAttack: {
        powerId: "source-custom",
        effectId: "homebrew",
      },
    },
  ],
  customDescriptors: [],
};

describe("character pack power identity", () => {
  it("does not activate a scoped modifier when a custom effect receives a portable key", async () => {
    const power = structuredClone(custom);
    delete power.modifiers[0].appliesTo;
    power.modifiers[0].modifier.appliesTo = ["effect-1"];
    power.modifiers[0].modifier.pricingByEffect = {
      "effect-1-1": { costPerRank: 8 },
    };
    const source: CharacterDocument = {
      ...data,
      id: "source-character",
      powers: [power],
      advantages: [],
    };
    const pack = exportCharacterPack({ characters: [source], folders: [] });
    const exported = pack.characters[0].powers[0];
    expect(exported.effects[0].id).not.toMatch(/^effect-1(-1)?$/);
    expect(exported.modifiers[0].modifier.appliesTo).toEqual(["effect-1"]);
    expect(exported.modifiers[0].modifier.pricingByEffect).toEqual({
      "effect-1-1": { costPerRank: 8 },
    });
    expect(cost(exported)).toBe(cost(power));
    const parsed = parseCharacterPack(JSON.stringify(pack));
    if (!parsed.ok) throw Error(JSON.stringify(parsed.errors));
    const repository = new LocalCharacterRepository("inactive-scope");
    const imported = await repository.importCharacterPack(parsed.plan);
    const saved = (await repository.getCharacter(imported.characterIds[0]))!;
    expect(cost(saved.powers[0])).toBe(cost(power));
  });
  it.each(["2", null, -1, 10000])(
    "rejects an invalid effective override cost (%j)",
    (costPerRank) => {
      const character: CharacterDocument = { ...data, id: "source-character" };
      const pack = exportCharacterPack({
        characters: [character],
        folders: [],
      });
      pack.characters[0].powers[2].modifiers[0].options = { costPerRank };
      expect(parseCharacterPack(JSON.stringify(pack))).toMatchObject({
        ok: false,
        errors: [
          expect.objectContaining({
            path: expect.stringContaining("options.costPerRank"),
          }),
        ],
      });
    },
  );

  it("preserves a valid configured price over the catalog and effect defaults", () => {
    const character: CharacterDocument = { ...data, id: "source-character" };
    const pack = exportCharacterPack({ characters: [character], folders: [] });
    pack.characters[0].powers[2].modifiers[0].options = { costPerRank: 4 };
    const parsed = parseCharacterPack(JSON.stringify(pack));
    if (!parsed.ok) throw Error(JSON.stringify(parsed.errors));
    const power = parsed.plan.characters[0].data.powers[2];
    expect(cost(power)).toBe(15);
  });
  it("round-trips catalog flaws with effect-specific negative pricing", () => {
    const regeneration = effect("regeneracao");
    const sourceFlaw = EFFECT_SPECIFIC_FLAWS.find(({ id }) => id === "fonte")!;
    const character: CharacterDocument = {
      ...data,
      id: "source-character",
      advantages: [],
      powers: [
        {
          ...protection,
          effects: [regeneration],
          modifiers: [
            {
              id: "source-flaw",
              modifierId: sourceFlaw.id,
              modifier: sourceFlaw,
              appliesTo: [regeneration.id],
              options: { sourceText: "Solar energy" },
            },
          ],
        },
      ],
    };
    const pack = exportCharacterPack({ characters: [character], folders: [] });
    const result = parseCharacterPack(JSON.stringify(pack));
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(
      result.plan.characters[0].data.powers[0].modifiers[0].modifier
        .pricingByEffect,
    ).toEqual(sourceFlaw.pricingByEffect);
  });

  it.each([null, [], { homebrew: { rankBasis: "invalid" } }])(
    "rejects malformed effect overrides before persistence (%j)",
    (pricing) => {
      const character: CharacterDocument = { ...data, id: "source-character" };
      const pack = exportCharacterPack({
        characters: [character],
        folders: [],
      });
      Object.assign(pack.characters[0].powers[2].modifiers[0].modifier, {
        pricingByEffect: pricing,
      });
      expect(parseCharacterPack(JSON.stringify(pack))).toMatchObject({
        ok: false,
        errors: [
          expect.objectContaining({
            path: expect.stringContaining("modifier.pricingByEffect"),
          }),
        ],
      });
    },
  );
  it.each(["original", "exported"])(
    "saves and reloads %s packs without changing rules or cost",
    async (source) => {
      const sourceCharacter: CharacterDocument = {
        ...data,
        id: "source-character",
      };
      const pack = exportCharacterPack({
        characters: [sourceCharacter],
        folders: [],
      });
      if (source === "original") {
        pack.characters[0].powers = structuredClone(data.powers);
        pack.characters[0].advantages = structuredClone(data.advantages);
      }
      const parsed = parseCharacterPack(JSON.stringify(pack));
      if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors));
      const repository = new LocalCharacterRepository(
        `power-roundtrip-${source}`,
      );
      const first = await repository.importCharacterPack(parsed.plan);
      const second = await repository.importCharacterPack(parsed.plan);
      const saved = (await repository.getCharacter(first.characterIds[0]))!;
      const copy = (await repository.getCharacter(second.characterIds[0]))!;

      expect(projectCharacterToughness(saved).protection).toBe(6);
      expect(listCharacterDamageAreaOptions(saved)).toEqual([
        expect.objectContaining({
          powerId: saved.powers[1].id,
          effectId: "dano",
          rank: 5,
        }),
      ]);
      expect(saved.powers.map(cost)).toEqual(data.powers.map(cost));
      expect(saved.powers[1].modifiers[0].id).not.toBe(
        copy.powers[1].modifiers[0].id,
      );
      expect(saved.powers[1].id).not.toBe(copy.powers[1].id);
      const persistedCustom = saved.powers[2];
      const effectId = persistedCustom.effects[0].id;
      expect(effectId).not.toBe("homebrew");
      expect(persistedCustom.modifiers[0].appliesTo).toEqual([effectId]);
      expect(saved.advantages[0].improvedCriticalAttack).toEqual({
        powerId: persistedCustom.id,
        effectId,
      });
      expect(data.powers[2].id).toBe("source-custom");
    },
  );
});
