import { describe, expect, it, vi } from "vitest";
import type { CharacterImportPlan } from "@/lib/character-exchange";
import type { CharacterData, CharacterDocument } from "@/lib/types/character";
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
    status: { powerLevel: 10, extraPoints: 0 },
    customDescriptors: [],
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
