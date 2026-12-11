import { describe, expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { calculatePowerPointBreakdown } from "@/modules/character-build/domain/economy";
import type { CharacterDocument, Folder } from "@/lib/types/character";
import { remapImportedPowers } from "./import";
import { calculatePowerCostDomain } from "@/modules/powers/domain/power-cost";
import { exportCharacterPack } from "./export";
import { listOmittedPowerImages } from "./export-media";

it("lists omitted nested power images without exposing their URLs or modifying source", () => {
  const child = { id: "a", name: "Alternativo", effects: [], modifiers: [], rank: 1, descriptors: [],
    image: { url: "file:///private.png", publicId: "private" } };
  const character = { ...fixtureCharacter, powers: [{ ...child, id: "p", name: "Poder", image: undefined, alternatives: [child] }] };
  expect(listOmittedPowerImages([character])).toEqual(["Mulher-Maravilha › Poder › Alternativo"]);
  const exported = exportCharacterPack({ characters: [character], folders: [] });
  expect(JSON.stringify(exported)).not.toContain("file:///private.png");
  expect(child.image.url).toBe("file:///private.png");
  expect(listOmittedPowerImages([])).toEqual([]);
});

import { parseCharacterPack } from "./parse";
import { serializeCharacterPack } from "./serialize";

it("round-trips signed defense adjustments and rejects malformed portable bonuses", () => {
  const adjustments = { esquiva: -2, resistencia: 3 };
  const portableFixture = {
    ...fixtureCharacter,
    identity: { ...fixtureCharacter.identity, profileImage: "" },
    skills: [{ ...fixtureCharacter.skills[0], id: "ATLETISMO" }],
  };
  const sheet = { ...portableFixture, defenses: { ...portableFixture.defenses!, manualBonuses: adjustments } };
  const pack = exportCharacterPack({ characters: [sheet], folders: [] });
  const imported = parseCharacterPack(JSON.stringify(pack));
  if (!imported.ok) throw new Error(JSON.stringify(imported.errors));
  expect(imported.plan.characters[0].data.defenses).toEqual(sheet.defenses);
  expect(pack.characters[0].defenses?.manualBonuses).not.toBe(adjustments);
  const old = parseCharacterPack(JSON.stringify(exportCharacterPack({ characters: [portableFixture], folders: [] })));
  if (!old.ok) throw new Error(JSON.stringify(old.errors));
  expect(old.plan.characters[0].data.defenses?.manualBonuses).toBeUndefined();
  for (const manualBonuses of [{ esquiva: "2" }, { esquiva: 1.5 }, { vigor: 1 }, { vontade: -10000 }]) {
    const invalid = { ...pack, characters: [{ ...pack.characters[0], defenses: { ...pack.characters[0].defenses, manualBonuses } }] };
    const result = parseCharacterPack(JSON.stringify(invalid));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.map((error) => error.path)).toContain("characters[0].defenses.manualBonuses");
  }
});

const folders: Folder[] = [
  {
    id: "root-folder",
    name: "Raiz",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  },
  {
    id: "vigilantes-folder",
    name: "Vigilantes",
    parentId: "root-folder",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  },
  {
    id: "other-folder",
    name: "Outros",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  },
];

const fixtureCharacter: CharacterDocument = {
  id: "character-1",
  userId: "user-1",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-02T00:00:00.000Z"),
  version: 3,
  adminHidden: true,
  identity: {
    name: "Diana Prince",
    heroName: "Mulher-Maravilha",
    alternateIdentity: "",
    gender: "Feminino",
    age: "30",
    height: "1,78 m",
    weight: "75 kg",
    eyes: "Azuis",
    hair: "Pretos",
    groupAffiliation: "Liga da Justica",
    baseOfOperations: "Themyscira",
    powerOrigin: "Divina",
    motivation: "Justica",
    placeOfBirth: "Themyscira",
    occupation: "Heroina",
    favoriteColor: "Vermelho",
    profileImage: "https://images.example/diana.png",
    imagePosition: 42,
    history: "Historia",
    complications: [
      { id: "complication-1", name: "Codigo", description: "Nunca matar" },
    ],
  },
  attributes: [
    {
      id: "forca",
      name: "Forca",
      abbreviation: "FOR",
      color: "red",
      value: 4,
      type: "attribute",
    },
    {
      id: "agilidade",
      name: "Agilidade",
      abbreviation: "AGI",
      color: "blue",
      value: 0,
      type: "attribute",
    },
  ],
  skills: [
    {
      id: "atletismo",
      name: "Atletismo",
      attribute: "FOR",
      value: 2,
      others: 0,
    },
    {
      id: "percepcao",
      name: "Percepcao",
      attribute: "PRE",
      value: 0,
      others: 0,
    },
    {
      id: "linguistica",
      name: "Linguistica",
      attribute: "INT",
      value: 0,
      others: 0,
      specialization: "Grego",
    },
  ],
  powers: [
    {
      id: "power-source",
      name: "Laco",
      rank: 5,
      descriptors: ["Magico"],
      effects: [
        {
          id: "effect-source",
          name: "Afligir",
          baseCost: 1,
          description: "",
          category: "controle",
          action: "padrao",
          range: "perto",
          duration: "instantaneo",
        },
        {
          id: "effect-two-source",
          name: "Imobilizar",
          baseCost: 1,
          description: "",
          category: "controle",
          action: "padrao",
          range: "perto",
          duration: "instantaneo",
        },
      ],
      modifiers: [
        {
          id: "instance-source",
          modifierId: "modifier-source",
          appliesTo: ["effect-source"],
          modifier: {
            id: "modifier-source",
            name: "Alcance",
            type: "extra",
            costPerRank: 1,
            description: "",
            appliesTo: ["effect-source"],
          },
        },
      ],
      image: { url: "https://images.example/laco.png", publicId: "laco" },
      effectOptions: { "effect-source": { customName: "Verdade", rank: 5 } },
      alternatives: [
        {
          id: "alternative-source",
          name: "Bracadeiras",
          rank: 3,
          descriptors: [],
          effects: [
            {
              id: "alternative-effect-source",
              name: "Defletir",
              baseCost: 1,
              description: "",
              category: "defesa",
              action: "reacao",
              range: "pessoal",
              duration: "instantaneo",
            },
          ],
          modifiers: [],
          effectOptions: { "alternative-effect-source": { rank: 3 } },
        },
      ],
    },
  ],
  advantages: [
    {
      id: "advantage-source",
      advantageId: "ataque_corpo_a_corpo",
      ranks: 2,
      notes: "Aplicado a golpes corpo a corpo.",
    },
  ],
  status: { powerLevel: 10, extraPoints: 2, condition: "saudavel" },
  defenses: { aparar: 3, esquiva: 4, fortitude: 5, resistencia: 6, vontade: 7 },
  customDescriptors: ["Amazonas"],
};

const fixtureCharacterInNestedFolder: CharacterDocument = {
  ...fixtureCharacter,
  id: "character-2",
  folderId: "vigilantes-folder",
};

const allCharacters = [
  fixtureCharacterInNestedFolder,
  { ...fixtureCharacter, id: "character-3", folderId: "other-folder" },
];

describe("character pack export", () => {
  it("rejects an empty character selection", () => {
    expect(() => exportCharacterPack({ characters: [], folders: [] })).toThrow(
      "At least one character must be selected for export",
    );
  });

  it("exports one character without runtime metadata", () => {
    const pack = exportCharacterPack({
      characters: [fixtureCharacter],
      folders,
    });

    expect(pack.characters).toHaveLength(1);
    expect(pack.characters[0]).not.toHaveProperty("id");
    expect(pack.characters[0]).not.toHaveProperty("userId");
    expect(pack.characters[0]).not.toHaveProperty("createdAt");
    expect(pack.characters[0].attributes).toEqual({ FOR: 4 });
    expect(pack.characters[0].identity).toMatchObject({
      profileImage: "https://images.example/diana.png",
      imagePosition: 42,
      complications: [{ name: "Codigo", description: "Nunca matar" }],
    });
    expect(pack.characters[0].identity.complications[0]).not.toHaveProperty(
      "id",
    );
    expect(pack.characters[0].skills).toEqual([
      { id: "atletismo", value: 2, others: 0 },
      { id: "linguistica", value: 0, others: 0, specialization: "Grego" },
    ]);
    expect(pack.characters[0].status).toEqual({
      powerLevel: 10,
      extraPoints: 2,
      condition: "saudavel",
    });
    expect(pack.characters[0].defenses).toEqual({
      aparar: 3,
      esquiva: 4,
      fortitude: 5,
      resistencia: 6,
      vontade: 7,
    });
    expect(pack.characters[0].customDescriptors).toEqual(["Amazonas"]);
    expect(pack.characters[0].advantages).toEqual([
      {
        id: "advantage-source",
        advantageId: "ataque_corpo_a_corpo",
        ranks: 2,
        notes: "Aplicado a golpes corpo a corpo.",
      },
    ]);
  });

  it("includes only ancestors for an individual export and all folders for a batch", () => {
    const individual = exportCharacterPack({
      characters: [fixtureCharacterInNestedFolder],
      folders,
    });
    const batch = exportCharacterPack({
      characters: allCharacters,
      folders,
      includeAllFolders: true,
    });

    expect(individual.folders.map((folder) => folder.name)).toEqual([
      "Raiz",
      "Vigilantes",
    ]);
    expect(individual.folders).toEqual([
      { key: "folder-1", name: "Raiz", parentKey: null },
      { key: "folder-2", name: "Vigilantes", parentKey: "folder-1" },
    ]);
    expect(individual.characters[0].folderKey).toBe("folder-2");
    expect(batch.folders).toHaveLength(folders.length);
  });

  it("assigns parent-first folder keys when a batch source is child-first", () => {
    const batch = exportCharacterPack({
      characters: allCharacters,
      folders: [folders[1], folders[0], folders[2]],
      includeAllFolders: true,
    });

    expect(batch.folders).toEqual([
      { key: "folder-1", name: "Raiz", parentKey: null },
      { key: "folder-2", name: "Vigilantes", parentKey: "folder-1" },
      { key: "folder-3", name: "Outros", parentKey: null },
    ]);
  });

  it("rekeys power trees without breaking local references or mutating the character", () => {
    const pack = exportCharacterPack({
      characters: [fixtureCharacter],
      folders: [],
    });
    const power = pack.characters[0].powers[0];
    const alternative = power.alternatives?.[0];

    expect(power.id).toBe("power-1");
    expect(power.effects[0].id).toBe("effect-1");
    expect(power.effectOptions).toEqual({
      "effect-1": { customName: "Verdade", rank: 5 },
    });
    expect(power.modifiers[0].id).toBe("modifier-instance-1");
    expect(power.modifiers[0].modifier.id).toBe("modifier-1");
    expect(power.modifiers[0].modifierId).toBe("modifier-1");
    expect(power.image).toBeUndefined();
    expect(alternative?.id).toBe("power-2");
    expect(alternative?.effects[0].id).toBe("effect-3");
    expect(alternative?.effectOptions).toEqual({ "effect-3": { rank: 3 } });
    expect(fixtureCharacter.powers[0].id).toBe("power-source");
    expect(fixtureCharacter.powers[0].effectOptions).toHaveProperty(
      "effect-source",
    );
  });

  it("rewrites targeted modifier references so exported power costs keep their target", () => {
    const power = exportCharacterPack({
      characters: [fixtureCharacter],
      folders: [],
    }).characters[0].powers[0];

    expect(power.modifiers[0].appliesTo).toEqual(["effect-1"]);
    expect(power.modifiers[0].modifier.appliesTo).toEqual(["effect-1"]);
    expect(
      calculatePowerCostDomain(
        power.effects,
        power.modifiers,
        power.effectOptions ?? {},
        power.rank,
      ),
    ).toBe(11);
  });

  it("serializes canonical JSON with two-space indentation", () => {
    const source = serializeCharacterPack(
      exportCharacterPack({ characters: [fixtureCharacter], folders: [] }),
    );

    expect(source).toContain('"format": "midnight.character-pack"');
    expect(source).toContain('\n  "version": 2');
    expect(source.endsWith("\n")).toBe(true);
    expect(() => JSON.parse(source)).not.toThrow();
  });

  it("round-trips an exported character without a profile image", () => {
    const exported = exportCharacterPack({
      characters: [
        {
          ...fixtureCharacter,
          identity: { ...fixtureCharacter.identity, profileImage: "" },
          skills: [{ ...fixtureCharacter.skills[0], id: "ATLETISMO" }],
        },
      ],
      folders: [],
    });

    const result = parseCharacterPack(serializeCharacterPack(exported));

    expect(result).toMatchObject({ ok: true });
    if (!result.ok)
      throw new Error("expected no-image export to be importable");
    expect(
      result.plan.characters[0].data.identity.profileImage,
    ).toBeUndefined();
    expect(result.plan.characters[0].data.advantages).toEqual(
      fixtureCharacter.advantages,
    );
  });
});

it("keeps catalog Removable pricing when exporting, parsing and importing a device power", () => {
  const power = structuredClone(fixtureCharacter.powers[0]);
  power.alternatives = [];
  power.effects = [{ ...power.effects[0], baseCost: 1 }];
  const sourceEffectId = power.effects[0].id;
  power.effectOptions = {[sourceEffectId]: {rank: 11}};
  power.modifiers = [{
    id: "removable-instance",
    modifierId: "removivel",
    modifier: {id: "removivel", name: "Removível", description: "Device", type: "falha", costPerRank: -1, isFlat: true},
    options: {removableMode: "easy", indestructible: true}
  }];
  const pack = exportCharacterPack({characters: [{...fixtureCharacter, skills: [], powers: [power]}], folders: []});
  const fresh = parseCharacterPack(serializeCharacterPack(pack));
  if (!fresh.ok) throw Error(JSON.stringify(fresh.errors));
  let counter = 0;
  const [pawn] = remapImportedPowers(fresh.pack.characters[0].powers, (kind) => `${kind}-new-${++counter}`);
  expect(pawn.effects[0].id).not.toBe(sourceEffectId);
  expect(pawn.modifiers[0].id).not.toBe("removable-instance");
  expect(pawn.modifiers[0].modifierId).toBe("removivel");
  expect(pawn.modifiers[0].options).toEqual({removableMode: "easy", indestructible: true});
  expect(calculatePowerCostDomain(pawn.effects, pawn.modifiers, pawn.effectOptions ?? {}, pawn.rank)).toBe(6);
  pack.characters[0].powers[0].modifiers[0].options = { removableMode: "forged", indestructible: true };
  expect(parseCharacterPack(serializeCharacterPack(pack)).ok).toBe(false);
});

it("round-trips old shared descriptors and new effect scopes under stable rekeyed bindings", () => {
  const first = fixtureCharacter.powers[0];
  const alternate = first.alternatives![0];
  const scoped = {
    ...first, descriptors: ["Magia"], primaryArrangementDescriptors: ["Fonte antiga"],
    effectDescriptors: { [first.effects[0].id]: ["Fogo", "Pressão"] },
    alternatives: [{ ...alternate, descriptors: ["Fonte alternativa"],
      effectDescriptors: { [alternate.effects[0].id]: ["Gelo"] } }],
  };
  const serialized = serializeCharacterPack(exportCharacterPack({
    characters: [{ ...fixtureCharacter, skills: [], powers: [scoped, { ...first, id: "old-power", alternatives: [] }] }], folders: [],
  }));
  const parsed = parseCharacterPack(serialized);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed));
  let id = 0;
  const imports = remapImportedPowers(parsed.pack.characters[0].powers, (kind) => `${kind}-scope-${++id}`);
  const [modern, legacy] = imports;
  expect(modern.descriptors).toEqual(["Magia"]);
  expect(modern.primaryArrangementDescriptors).toEqual(["Fonte antiga"]);
  expect(modern.effectDescriptors?.[modern.effects[0].id]).toEqual(["Fogo", "Pressão"]);
  const variation = modern.alternatives![0];
  expect(variation.descriptors).toEqual(["Fonte alternativa"]);
  expect(variation.effectDescriptors?.[variation.effects[0].id]).toEqual(["Gelo"]);
  expect(legacy.descriptors).toEqual(first.descriptors);
  expect(legacy.effectDescriptors?.[legacy.effects[0].id]).toBeUndefined();
});

it("keeps a rank-6 fractional effect cost in the budget through portable export and import", () => {
  const effect = EFFECTS.find(({ id }) => id === "protecao")!;
  const power = {
    ...structuredClone(fixtureCharacter.powers[0]),
    rank: 6,
    alternatives: [],
    effects: [effect],
    effectOptions: { [effect.id]: { rank: 6 } },
    modifiers: [{
      id: "limited-instance",
      modifierId: "limitado",
      modifier: { id: "limitado", name: "Limitado", description: "", type: "falha" as const, costPerRank: -1 },
      appliesTo: [effect.id],
      options: { rank: 6 },
    }],
  };
  const pack = exportCharacterPack({ characters: [{ ...fixtureCharacter, skills: [], powers: [power] }], folders: [] });
  const parsed = parseCharacterPack(serializeCharacterPack(pack));
  if (!parsed.ok) throw Error(JSON.stringify(parsed.errors));
  let counter = 0;
  const imported = remapImportedPowers(parsed.pack.characters[0].powers, (kind) => kind + "-fractional-" + (++counter));
  for (const powers of [[power], imported]) {
    const other = { ...fixtureCharacter, skills: [], powers };
    const budget = calculatePowerPointBreakdown({
      ...other,
      powerLevel: other.status.powerLevel,
      extraPoints: other.status.extraPoints,
      defenses: { aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0 },
    });
    expect(budget.spentByCategory.powers).toBe(3);
  }
});
