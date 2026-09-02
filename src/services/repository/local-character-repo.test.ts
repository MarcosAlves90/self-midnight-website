import { describe, expect, it, vi } from "vitest";
import type { CharacterData } from "@/lib/types/character";
import { LazyCharacterRepository } from "./lazy-character-repo";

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

describe("LazyCharacterRepository local mode", () => {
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
