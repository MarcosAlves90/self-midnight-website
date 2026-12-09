import { describe, expect, it } from "vitest";

import { exportCharacterPack } from "./export";
import { createPowerReferences } from "./power-keys";
import { remapImportedAssets, remapImportedPowers } from "./import";
import { parseCharacterPack } from "./parse";
import type { CharacterDocument } from "@/lib/types/character";
import type { Power } from "@/modules/powers/domain/types";

const power: Power = {
  id: "power-source",
  name: "Armadura de força",
  effects: [],
  rank: 4,
  descriptors: ["tecnologia"],
  modifiers: [],
};

const character: CharacterDocument = {
  id: "character-1",
  userId: "user-1",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  version: 1,
  identity: {
    name: "Aline",
    heroName: "Sentinela",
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
    favoriteColor: "",
    history: "",
    complications: [],
  },
  constructProfile: {
    kind: "construct",
    absentAbilities: "intellect-presence",
    noStamina: true,
    fortitudeImmunity: true,
  },
  attributes: [],
  skills: [],
  powers: [power],
  advantages: [
    { id: "equipment-advantage", advantageId: "equipamento", ranks: 2 },
  ],
  status: { powerLevel: 10, extraPoints: 0 },
  customDescriptors: [],
  assets: [
    {
      id: "device-source",
      name: "Exotraje",
      kind: "device",
      pointCost: 4,
      linkedPowerIds: ["power-source"],
    },
    {
      id: "equipment-source",
      name: "Kit médico",
      kind: "equipment",
      pointCost: 3,
      profile: {
        kind: "armor",
        category: "modern",
        protectionRank: 4,
        limitedTo: "balístico",
      },
    },
    {
      id: "vehicle-source",
      name: "Motocicleta",
      kind: "equipment",
      pointCost: 4,
      profile: {
        kind: "vehicle",
        size: "medium",
        strength: 0,
        speed: [{ mode: "ground", effectId: "speed", rank: 5 }],
        defense: 0,
        toughness: 5,
      },
    },
    {
      id: "headquarters-source",
      name: "Base dos Guardiões",
      kind: "equipment",
      pointCost: 5,
      profile: {
        kind: "headquarters",
        size: "large",
        toughness: 8,
        features: ["laboratório", "sistema de segurança"],
      },
    },
  ],
};

describe("character asset exchange", () => {
  it("exports assets and remaps device power links to portable power ids", () => {
    const pack = exportCharacterPack({ characters: [character], folders: [] });

    expect(pack.characters[0].assets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "device-source",
          linkedPowerIds: ["power-1"],
        }),
        expect.objectContaining({ id: "equipment-source" }),
        expect.objectContaining({
          id: "vehicle-source",
          profile: expect.objectContaining({ kind: "vehicle" }),
        }),
        expect.objectContaining({
          id: "headquarters-source",
          profile: expect.objectContaining({ kind: "headquarters" }),
        }),
      ]),
    );
    expect(pack.characters[0].assets).toHaveLength(4);
    expect(pack.characters[0].constructProfile).toEqual(
      character.constructProfile,
    );
  });

  it("accepts a legacy pack without assets and preserves assets in a round trip", () => {
    const exported = exportCharacterPack({
      characters: [character],
      folders: [],
    });
    const result = parseCharacterPack(JSON.stringify(exported));

    expect(result).toMatchObject({ ok: true });
    if (!result.ok) throw new Error("expected asset pack to parse");
    expect(result.plan.characters[0].data.assets).toEqual(
      exported.characters[0].assets,
    );

    const legacy = structuredClone(exported);
    delete legacy.characters[0].assets;
    expect(parseCharacterPack(JSON.stringify(legacy))).toMatchObject({
      ok: true,
    });
  });

  it("remaps device links after imported powers receive runtime ids", () => {
    const sourceAssets = structuredClone(character.assets);
    const references = createPowerReferences();
    const importedPowers = remapImportedPowers(
      [power],
      (kind) => `${kind}-generated`,
      references,
    );
    const importedAssets = remapImportedAssets(character.assets, references.powerIds);

    expect(importedPowers[0].id).toBe("power-generated");
    expect(importedAssets?.[0].linkedPowerIds).toEqual(["power-generated"]);
    expect(importedAssets?.[1].linkedPowerIds).toBeUndefined();
    expect(character.assets).toEqual(sourceAssets);
  });

  it("preserves edited Device operational metadata and remaps the linked power", () => {
    const edited = {
      ...character,
      assets: character.assets?.map((asset) =>
        asset.id === "device-source"
          ? {
              ...asset,
              deviceRemovability: "easily-removable" as const,
              deviceIndestructible: true,
            }
          : asset,
      ),
    };
    const exported = exportCharacterPack({ characters: [edited], folders: [] });
    const parsed = parseCharacterPack(JSON.stringify(exported));
    if (!parsed.ok) throw new Error("expected Device pack to parse");
    const items = parsed.plan.characters[0].data.assets;
    const imported = remapImportedAssets(
      items,
      new Map([["power-1", "runtime-power"]]),
    );
    expect(
      imported?.find((asset) => asset.id === "device-source"),
    ).toMatchObject({
      deviceRemovability: "easily-removable",
      deviceIndestructible: true,
      linkedPowerIds: ["runtime-power"],
    });
    expect(items?.[0].linkedPowerIds).toEqual(["power-1"]);
  });

  it("preserves a weapon or armor profile in an export/import round trip", () => {
    const pack = exportCharacterPack({ characters: [character], folders: [] });
    const parsed = parseCharacterPack(JSON.stringify(pack));

    expect(parsed).toMatchObject({ ok: true });
    if (!parsed.ok) throw new Error("expected profiled asset pack to parse");
    expect(parsed.plan.characters[0].data.assets?.[1]).toMatchObject({
      profile: {
        kind: "armor",
        category: "modern",
        protectionRank: 4,
        limitedTo: "balístico",
      },
    });
  });

  it("rejects a malformed operational profile at the portable pack boundary", () => {
    const pack = exportCharacterPack({ characters: [character], folders: [] });
    const malformed = structuredClone(pack);
    malformed.characters[0].assets![1].profile = {
      kind: "armor",
      category: "shield",
      impervious: true,
    };

    const parsed = parseCharacterPack(JSON.stringify(malformed));

    expect(parsed).toMatchObject({ ok: false });
    if (parsed.ok) throw new Error("expected malformed profile to be rejected");
    expect(parsed.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: "characters[0].assets[1].profile",
        }),
      ]),
    );
  });

  it("rejects a vehicle whose values contradict its size at the portable boundary", () => {
    const pack = exportCharacterPack({ characters: [character], folders: [] });
    const malformed = structuredClone(pack);
    malformed.characters[0].assets![2].profile = {
      kind: "vehicle",
      size: "large",
      strength: 3,
      speed: [],
      defense: -2,
      toughness: 6,
    };

    const parsed = parseCharacterPack(JSON.stringify(malformed));

    expect(parsed).toMatchObject({ ok: false });
    if (parsed.ok) throw new Error("expected malformed vehicle to be rejected");
    expect(parsed.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: "characters[0].assets[2].profile.strength",
        }),
        expect.objectContaining({
          path: "characters[0].assets[2].profile.speed",
        }),
      ]),
    );
  });

  it("preserves a headquarters profile in an export/import round trip", () => {
    const pack = exportCharacterPack({ characters: [character], folders: [] });
    const parsed = parseCharacterPack(JSON.stringify(pack));

    expect(parsed).toMatchObject({ ok: true });
    if (!parsed.ok) throw new Error("expected headquarters pack to parse");
    expect(parsed.plan.characters[0].data.assets?.[3]).toMatchObject({
      profile: {
        kind: "headquarters",
        size: "large",
        toughness: 8,
        features: ["laboratório", "sistema de segurança"],
      },
    });
  });

  it("rejects a headquarters with invalid Toughness at the portable boundary", () => {
    const pack = exportCharacterPack({ characters: [character], folders: [] });
    const malformed = structuredClone(pack);
    malformed.characters[0].assets![3].profile = {
      kind: "headquarters",
      size: "small",
      toughness: 7,
      features: ["laboratório", " laboratório "],
    };

    const parsed = parseCharacterPack(JSON.stringify(malformed));

    expect(parsed).toMatchObject({ ok: false });
    if (parsed.ok)
      throw new Error("expected malformed headquarters to be rejected");
    expect(parsed.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: "characters[0].assets[3].profile.toughness",
        }),
        expect.objectContaining({
          path: "characters[0].assets[3].profile.features",
        }),
      ]),
    );
  });

  it("preserves a construct profile in an export/import round trip", () => {
    const pack = exportCharacterPack({ characters: [character], folders: [] });
    const parsed = parseCharacterPack(JSON.stringify(pack));

    expect(parsed).toMatchObject({ ok: true });
    if (!parsed.ok) throw new Error("expected construct pack to parse");
    expect(parsed.plan.characters[0].data.constructProfile).toEqual(
      character.constructProfile,
    );
  });

  it("preserves restored Intellect without granting Presence or Stamina on import", () => {
    const pack = exportCharacterPack({ characters: [character], folders: [] });
    const row = pack.characters[0];
    row.attributes.INT = -4;
    row.constructProfile = { ...row.constructProfile!, restoredAbilities: ["INT"] };
    const result = parseCharacterPack(JSON.stringify(pack));
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const sheet = result.plan.characters[0].data;
    expect(sheet.constructProfile?.restoredAbilities).toEqual(["INT"]);
    expect(sheet.attributes.find(({ id }) => id === "INT")?.value).toBe(-4);
    row.attributes.INT = -5;
    expect(parseCharacterPack(JSON.stringify(pack))).toMatchObject({
      ok: false, errors: expect.arrayContaining([expect.objectContaining({ path: "characters[0].attributes.INT" })]),
    });
  });

  it("rejects a construct profile that does not follow the book invariants", () => {
    const pack = exportCharacterPack({ characters: [character], folders: [] });
    const malformed = structuredClone(pack);
    const malformedCharacter = malformed.characters[0] as unknown as Record<
      string,
      unknown
    >;
    malformedCharacter.constructProfile = {
      kind: "construct",
      absentAbilities: "presence-only",
      noStamina: false,
      fortitudeImmunity: false,
    };

    const parsed = parseCharacterPack(JSON.stringify(malformed));

    expect(parsed).toMatchObject({ ok: false });
    if (parsed.ok)
      throw new Error("expected malformed construct to be rejected");
    expect(parsed.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: "characters[0].constructProfile.absentAbilities",
        }),
        expect.objectContaining({
          path: "characters[0].constructProfile.noStamina",
        }),
        expect.objectContaining({
          path: "characters[0].constructProfile.fortitudeImmunity",
        }),
      ]),
    );
  });
});
