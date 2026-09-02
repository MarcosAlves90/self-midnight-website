import { describe, expect, it, vi } from "vitest";
import type { CharacterImportPlan } from "@/lib/character-exchange";
import type { CharacterData, CharacterDocument } from "@/lib/types/character";
import type { Power } from "@/modules/powers/domain/types";
import { LazyCharacterRepository } from "./lazy-character-repo";
import { LocalCharacterRepository } from "./local-character-repo";

function characterData(userId: string): CharacterData {
  return {
    userId,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    version: 1,
    identity: {
      name: "Teste Local",
      heroName: "Local",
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
    powers: [],
    advantages: [],
    status: { powerLevel: 10, extraPoints: 0 },
    customDescriptors: [],
  };
}

function importedPower(): Power {
  return {
    id: "external-power",
    name: "Imported Power",
    rank: 3,
    descriptors: [],
    effects: [
      {
        id: "external-effect",
        name: "Imported Effect",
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
        id: "external-instance",
        modifierId: "external-modifier",
        appliesTo: ["external-effect"],
        modifier: {
          id: "external-modifier",
          name: "Imported Modifier",
          type: "extra",
          costPerRank: 1,
          description: "",
          appliesTo: ["external-effect"],
        },
      },
    ],
    effectOptions: { "external-effect": { rank: 2 } },
    alternatives: [
      {
        id: "external-alternative",
        name: "Imported Alternative",
        rank: 1,
        descriptors: [],
        effects: [
          {
            id: "external-alternative-effect",
            name: "Alternative Effect",
            baseCost: 1,
            description: "",
            category: "defesa",
            action: "reacao",
            range: "pessoal",
            duration: "instantaneo",
          },
        ],
        modifiers: [
          {
            id: "external-alternative-instance",
            modifierId: "external-alternative-modifier",
            appliesTo: ["external-alternative-effect"],
            modifier: {
              id: "external-alternative-modifier",
              name: "Alternative Modifier",
              type: "falha",
              costPerRank: 1,
              description: "",
              appliesTo: ["external-alternative-effect"],
            },
          },
        ],
        effectOptions: { "external-alternative-effect": { rank: 1 } },
      },
    ],
  };
}

const importPlan: CharacterImportPlan = {
  folders: [
    { key: "root", name: "Raiz", parentKey: null },
    { key: "child", name: "Filhos", parentKey: "root" },
  ],
  characters: [
    {
      folderKey: "child",
      data: {
        ...characterData("external-user"),
        identity: { ...characterData("external-user").identity, heroName: "A" },
        powers: [importedPower()],
      },
    },
    {
      data: {
        ...characterData("external-user"),
        identity: { ...characterData("external-user").identity, heroName: "B" },
      },
    },
  ],
};

describe("LazyCharacterRepository local mode", () => {
  it("hydrates imported documents missing advantages without losing existing fields", async () => {
    const plan = structuredClone(importPlan);
    delete (plan.characters[0].data as unknown as Record<string, unknown>).advantages;
    const repository = new LocalCharacterRepository(`incomplete-import-${Date.now()}`);

    const result = await repository.importCharacterPack(plan);
    const character = await repository.getCharacter(result.characterIds[0]);

    expect(character?.advantages).toEqual([]);
    expect(character?.identity.heroName).toBe("A");
    expect(character?.powers).toHaveLength(1);
  });

  it("hydrates a new legacy-shaped document with empty advantages through editing", async () => {
    const repository = new LocalCharacterRepository("legacy-user");
    const legacyData = characterData(repository.userId) as unknown as CharacterData;
    delete (legacyData as unknown as Record<string, unknown>).advantages;

    const characterId = await repository.saveCharacter(legacyData);
    expect((await repository.getCharacter(characterId))?.advantages).toEqual([]);

    const update = await repository.updateCharacter(characterId, {
      identity: { ...legacyData.identity, name: "Editado" },
    });

    expect(update).toEqual({ success: true, newVersion: 2 });
    expect((await repository.getCharacter(characterId))?.advantages).toEqual([]);
  });

  it("omits absent alternatives with the same import projection as Firebase", async () => {
    const plan = structuredClone(importPlan);
    delete (plan.characters[0].data.powers[0] as Power).alternatives;
    const repository = new LocalCharacterRepository(
      `without-alternatives-${Date.now()}-${Math.random()}`,
    );

    const result = await repository.importCharacterPack(plan);
    const character = await repository.getCharacter(result.characterIds[0]);

    expect(character?.powers[0]).not.toHaveProperty("alternatives");
  });

  it("imports a plan atomically with new IDs and mapped folders", async () => {
    const repository = new LocalCharacterRepository("import-user");
    const events: CharacterDocument[][] = [];
    const unsubscribe = repository.onCharactersChange((characters) =>
      events.push(characters),
    );
    await Promise.resolve();
    await Promise.resolve();
    events.length = 0;

    const result = await repository.importCharacterPack(importPlan);
    const characters = await repository.listCharacters();
    const folders = await repository.listFolders();
    unsubscribe();

    expect(result.characterIds).toHaveLength(2);
    expect(new Set(result.characterIds).size).toBe(2);
    expect(folders).toHaveLength(2);
    expect(folders.find((folder) => folder.name === "Filhos")?.parentId).toBe(
      result.folderIds.root,
    );
    expect(
      characters.every((character) => character.userId === "import-user"),
    ).toBe(true);
    expect(
      characters.find((character) => character.identity.heroName === "A")
        ?.folderId,
    ).toBe(result.folderIds.child);
    expect(events).toHaveLength(1);
    expect(events.at(-1)).toHaveLength(2);

    const power = characters.find(
      (character) => character.identity.heroName === "A",
    )?.powers[0];
    const alternative = power?.alternatives?.[0];
    const effectId = power?.effects[0].id;
    const alternativeEffectId = alternative?.effects[0].id;
    expect(power?.id).not.toBe("external-power");
    expect(effectId).not.toBe("external-effect");
    expect(power?.effectOptions).toEqual({ [effectId as string]: { rank: 2 } });
    expect(power?.modifiers[0].id).not.toBe("external-instance");
    expect(power?.modifiers[0].modifierId).not.toBe("external-modifier");
    expect(power?.modifiers[0].modifier.id).toBe(
      power?.modifiers[0].modifierId,
    );
    expect(power?.modifiers[0].appliesTo).toEqual([effectId]);
    expect(power?.modifiers[0].modifier.appliesTo).toEqual([effectId]);
    expect(alternative?.id).not.toBe("external-alternative");
    expect(alternativeEffectId).not.toBe("external-alternative-effect");
    expect(alternative?.effectOptions).toEqual({
      [alternativeEffectId as string]: { rank: 1 },
    });
    expect(alternative?.modifiers[0].appliesTo).toEqual([alternativeEffectId]);
    expect(alternative?.modifiers[0].modifier.appliesTo).toEqual([
      alternativeEffectId,
    ]);
  });

  it("fails without changing memory, storage, or listeners when storage rejects a write", async () => {
    const previousWindow = Object.getOwnPropertyDescriptor(
      globalThis,
      "window",
    );
    const previousStorage = Object.getOwnPropertyDescriptor(
      globalThis,
      "localStorage",
    );
    const values = new Map<string, string>();
    let writeCount = 0;
    let failOnWrite = Number.POSITIVE_INFINITY;
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        writeCount += 1;
        if (writeCount === failOnWrite)
          throw new Error("storage quota exceeded");
        values.set(key, value);
      },
      removeItem: (key: string) => values.delete(key),
    };

    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {},
    });
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: storage,
    });

    try {
      const userId = `storage-failure-${Date.now()}-${Math.random()}`;
      const repository = new LocalCharacterRepository(userId);
      await repository.saveCharacter(characterData(userId));
      const beforeCharacters = await repository.listCharacters();
      const beforeFolders = await repository.listFolders();
      const beforeStorage = new Map(values);
      const events: CharacterDocument[][] = [];
      const unsubscribe = repository.onCharactersChange((characters) =>
        events.push(characters),
      );
      await Promise.resolve();
      await Promise.resolve();
      events.length = 0;
      writeCount = 0;
      failOnWrite = 2;

      await expect(repository.importCharacterPack(importPlan)).rejects.toThrow(
        "storage quota exceeded",
      );

      expect(await repository.listCharacters()).toEqual(beforeCharacters);
      expect(await repository.listFolders()).toEqual(beforeFolders);
      expect(values).toEqual(beforeStorage);
      expect(events).toHaveLength(0);
      unsubscribe();
    } finally {
      if (previousWindow) {
        Object.defineProperty(globalThis, "window", previousWindow);
      } else {
        Reflect.deleteProperty(globalThis, "window");
      }
      if (previousStorage) {
        Object.defineProperty(globalThis, "localStorage", previousStorage);
      } else {
        Reflect.deleteProperty(globalThis, "localStorage");
      }
    }
  });

  it("persists characters without importing or requiring Firebase", async () => {
    const userId = `local-test-${Date.now()}`;
    const repository = new LazyCharacterRepository(userId);

    const characterId = await repository.saveCharacter(characterData(userId));
    const character = await repository.getCharacter(characterId);

    expect(character).toMatchObject({
      id: characterId,
      userId,
      identity: { name: "Teste Local", heroName: "Local" },
    });
  });

  it("notifies subscribers after local writes", async () => {
    const userId = `local-subscription-${Date.now()}`;
    const repository = new LazyCharacterRepository(userId);
    const snapshots: string[][] = [];
    const unsubscribe = repository.onCharactersChange((characters) => {
      snapshots.push(characters.map((character) => character.id));
    });

    const characterId = await repository.saveCharacter(characterData(userId));
    await new Promise((resolve) => setTimeout(resolve, 0));
    unsubscribe();

    expect(snapshots.at(-1)).toEqual([characterId]);
  });

  it("limits recent character snapshots", async () => {
    const userId = `local-recent-${Date.now()}`;
    const repository = new LazyCharacterRepository(userId);
    const snapshots: string[][] = [];
    const unsubscribe = repository.onRecentCharactersChange(2, (characters) =>
      snapshots.push(characters.map((character) => character.id)),
    );
    const characterIds: string[] = [];

    vi.useFakeTimers();
    try {
      for (const [index, name] of [
        "Primeiro",
        "Segundo",
        "Terceiro",
      ].entries()) {
        vi.setSystemTime(new Date(`2026-01-0${index + 1}T00:00:00.000Z`));
        characterIds.push(
          await repository.saveCharacter({
            ...characterData(userId),
            identity: { ...characterData(userId).identity, name },
          }),
        );
      }

      await Promise.resolve();
      await Promise.resolve();

      expect(snapshots.at(-1)).toEqual(characterIds.slice(-2).reverse());
    } finally {
      unsubscribe();
      vi.useRealTimers();
    }
  });
});
