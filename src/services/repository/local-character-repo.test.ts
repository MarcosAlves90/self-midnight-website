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

function stubLocalStorage() {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
  vi.stubGlobal("window", {});
  vi.stubGlobal("localStorage", storage);
  return { storage, values, restore: () => vi.unstubAllGlobals() };
}

describe("LazyCharacterRepository local mode", () => {
  it("projects validated local appearance after a versioned save, and clears only appearance on reset", async () => {
    const { restore } = stubLocalStorage();
    const ownerId = "appearance-local-owner-fixture";
    const source = JSON.stringify({ version: 1, name: "Ficha fictícia", frame: "corsair",
      accent: { mode: "preset" }, layout: "classic", portrait: { fit: "cover" }, ornaments: [] });
    try {
      const repository = new LocalCharacterRepository(ownerId);
      const original = characterData(ownerId);
      const id = await repository.saveCharacter(original);
      const revision = repository.getCardAppearanceRevision(id)!;
      const other = new LocalCharacterRepository("appearance-local-other-fixture");
      await expect(other.changeCardAppearance(id, revision, source)).resolves.toEqual({ kind: "unavailable" });
      await expect(repository.changeCardAppearance(id, revision, source)).resolves.toMatchObject({ kind: "saved", version: 2 });
      await expect(repository.changeCardAppearance(id, revision, null)).resolves.toEqual({ kind: "conflict", version: 2 });
      const after = new LocalCharacterRepository(ownerId);
      after.refreshFromStorage();
      expect(await after.getCharacter(id)).toMatchObject({ cardAppearance: { frame: "corsair" }, identity: original.identity });
      await expect(after.changeCardAppearance(id, after.getCardAppearanceRevision(id)!, null)).resolves.toMatchObject({ kind: "saved", version: 3 });
      expect(await after.getCharacter(id)).toMatchObject({ version: 3, identity: original.identity });
      expect(await after.getCharacter(id)).not.toHaveProperty("cardAppearance");
    } finally {
      restore();
    }
  });

  it("fences an appearance draft across local same-version replacement or recreation", async () => {
    const { restore } = stubLocalStorage();
    try {
      const repo = new LocalCharacterRepository("local-appearance-recreated-fixture");
      const data = characterData(repo.userId);
      const id = await repo.saveCharacter(data);
      const first = repo.getCardAppearanceRevision(id)!;
      await repo.saveCharacter(data, id);
      const replacement = repo.getCardAppearanceRevision(id)!;
      expect(first.version).toBe(replacement.version);
      expect(first.editEpoch).not.toBe(replacement.editEpoch);
      await expect(repo.changeCardAppearance(id, first, null)).resolves.toEqual({ kind: "conflict", version: replacement.version });
      await repo.deleteCharacter(id);
      await repo.saveCharacter(data, id);
      const recreated = repo.getCardAppearanceRevision(id)!;
      expect(recreated.version).toBe(replacement.version);
      expect(recreated.editEpoch).not.toBe(replacement.editEpoch);
      await expect(repo.changeCardAppearance(id, replacement, null)).resolves.toEqual({ kind: "conflict", version: recreated.version });
      const template = JSON.stringify({ version: 1, name: "Teste", frame: "modern", accent: { mode: "preset" },
        layout: "classic", portrait: { fit: "cover" }, ornaments: [] });
      await expect(repo.changeCardAppearance(id, replacement, template)).resolves.toEqual({ kind: "conflict", version: recreated.version });
      expect(await repo.getCharacter(id)).not.toHaveProperty("cardAppearance");
      expect(await repo.getCharacter(id)).not.toHaveProperty("localAppearanceEpoch");
    } finally {
      restore();
    }
  });

  it("generic creation, editing and importing cannot author card appearance", async () => {
    const repository = new LocalCharacterRepository("fixture-no-generic-appearance");
    const data = Object.assign(characterData(repository.userId), { cardAppearance: "not a template" });
    const id = await repository.saveCharacter(data);
    expect(await repository.getCharacter(id)).not.toHaveProperty("cardAppearance");
    await repository.updateCharacter(id, Object.assign({ identity: data.identity }, { cardAppearance: "not trusted" }));
    expect(await repository.getCharacter(id)).not.toHaveProperty("cardAppearance");
    const plan = structuredClone(importPlan);
    Object.assign(plan.characters[0].data, { cardAppearance: "portable unknown", unrelatedDocumentation: "keep" });
    const imported = await repository.importCharacterPack(plan);
    expect(await repository.getCharacter(imported.characterIds[0])).toMatchObject({ unrelatedDocumentation: "keep" });
    expect(await repository.getCharacter(imported.characterIds[0])).not.toHaveProperty("cardAppearance");
  });

  it("full local save carries previously stored appearance without silently replacing it", async () => {
    const { storage, restore } = stubLocalStorage();
    const userId = "fixture-preserve-stored-appearance";
    try {
      const repository = new LocalCharacterRepository(userId);
      const data = characterData(userId);
      const key = `midnight-local-characters:${encodeURIComponent(userId)}`;
      const id = await repository.saveCharacter(data);
      const records = JSON.parse(storage.getItem(key) ?? "[]") as Array<Record<string, unknown>>;
      records[0].cardAppearance = "future format marker";
      storage.setItem(key, JSON.stringify(records));
      await repository.saveCharacter(Object.assign(data, { cardAppearance: "untrusted replacement" }), id);
      const after = JSON.parse(storage.getItem(key) ?? "[]") as Array<Record<string, unknown>>;
      expect(after[0].cardAppearance).toBe("future format marker");
    } finally {
      restore();
    }
  });

  it("hydrates imported documents missing advantages without losing existing fields", async () => {
    const plan = structuredClone(importPlan);
    delete (plan.characters[0].data as unknown as Record<string, unknown>)
      .advantages;
    const repository = new LocalCharacterRepository(
      `incomplete-import-${Date.now()}`,
    );

    const result = await repository.importCharacterPack(plan);
    const character = await repository.getCharacter(result.characterIds[0]);

    expect(character?.advantages).toEqual([]);
    expect(character?.identity.heroName).toBe("A");
    expect(character?.powers).toHaveLength(1);
  });

  it("hydrates a new legacy-shaped document with empty advantages through editing", async () => {
    const repository = new LocalCharacterRepository("legacy-user");
    const legacyData = characterData(
      repository.userId,
    ) as unknown as CharacterData;
    delete (legacyData as unknown as Record<string, unknown>).advantages;

    const characterId = await repository.saveCharacter(legacyData);
    expect((await repository.getCharacter(characterId))?.advantages).toEqual(
      [],
    );

    const update = await repository.updateCharacter(characterId, {
      identity: { ...legacyData.identity, name: "Editado" },
    });

    expect(update).toEqual({ success: true, newVersion: 2 });
    expect((await repository.getCharacter(characterId))?.advantages).toEqual(
      [],
    );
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

  it("retains local catalog lineage when a full existing-sheet replacement omits it", async () => {
    const userId = `local-catalog-${Date.now()}`;
    const repository = new LocalCharacterRepository(userId);
    const data = characterData(userId);
    const id = await repository.saveCharacter(data);
    const source = { id: "midnight-field-beacon", version: 1 };
    const item = { id: "catalog-local", name: "Cópia de teste", kind: "equipment" as const, pointCost: 1 };
    await repository.updateCharacter(id, { assets: [{ ...item, catalogSource: source }] });
    await repository.saveCharacter({ ...data, assets: [{ ...item, name: "Editado sem origem" }] }, id);
    expect((await repository.getCharacter(id))?.assets).toEqual([{ ...item, name: "Editado sem origem", catalogSource: source }]);
  });

  it("notifies subscribers after local writes", async () => {
    const userId = `local-subscription-${Date.now()}`;
    const repository = new LazyCharacterRepository(userId);
    const snapshots: string[][] = [];
    const unsubscribe = repository.onCharactersChange((characters) => {
      snapshots.push(characters.map((character) => character.id));
    });
    await Promise.resolve();
    await Promise.resolve();

    const characterId = await repository.saveCharacter(characterData(userId));
    await new Promise((resolve) => setTimeout(resolve, 0));
    unsubscribe();

    expect(snapshots.at(-1)).toEqual([characterId]);
  });

  it("preserves the authoritative awarded balance when updating from a stale tab", async () => {
    const { storage, restore } = stubLocalStorage();
    const userId = `stale-update-${Date.now()}-${Math.random()}`;
    try {
      const repository = new LocalCharacterRepository(userId);
      const characterId = await repository.saveCharacter(characterData(userId));
      await repository.getCharacter(characterId);
      storage.setItem(
        "midnight-local-power-point-state-v1",
        JSON.stringify({
          grants: [],
          balances: [{ userId, characterId, balance: 7 }],
        }),
      );

      await repository.updateCharacter(characterId, {
        identity: { ...characterData(userId).identity, name: "Atualizado" },
      });

      const storedCharacters = JSON.parse(
        storage.getItem(
          `midnight-local-characters:${encodeURIComponent(userId)}`,
        ) ?? "[]",
      ) as Array<Record<string, unknown>>;
      expect(
        storedCharacters.find((character) => character.id === characterId)
          ?.awardedPowerPoints,
      ).toBe(7);
    } finally {
      restore();
    }
  });

  it("preserves the authoritative awarded balance when saving an existing stale character", async () => {
    const { storage, restore } = stubLocalStorage();
    const userId = `stale-save-${Date.now()}-${Math.random()}`;
    try {
      const repository = new LocalCharacterRepository(userId);
      const characterId = await repository.saveCharacter(characterData(userId));
      await repository.getCharacter(characterId);
      storage.setItem(
        "midnight-local-power-point-state-v1",
        JSON.stringify({
          grants: [],
          balances: [{ userId, characterId, balance: 5 }],
        }),
      );

      await repository.saveCharacter(
        { ...characterData(userId), awardedPowerPoints: 999 },
        characterId,
      );

      const storedCharacters = JSON.parse(
        storage.getItem(
          `midnight-local-characters:${encodeURIComponent(userId)}`,
        ) ?? "[]",
      ) as Array<Record<string, unknown>>;
      expect(
        storedCharacters.find((character) => character.id === characterId)
          ?.awardedPowerPoints,
      ).toBe(5);
    } finally {
      restore();
    }
  });

  it("refreshes folders under the shared lock before every folder mutation", async () => {
    const { storage, restore } = stubLocalStorage();
    const userId = `folder-lock-${Date.now()}-${Math.random()}`;
    let lockTail = Promise.resolve();
    const request = vi.fn(
      (_name: string, operation: () => Promise<unknown>) => {
        const result = lockTail.then(operation);
        lockTail = result.then(
          () => undefined,
          () => undefined,
        );
        return result;
      },
    );
    vi.stubGlobal("navigator", { locks: { request } });

    try {
      const repository = new LocalCharacterRepository(userId);
      const initialId = await repository.createFolder("Initial");
      request.mockClear();
      const storageKey = `midnight-local-folders:${encodeURIComponent(userId)}`;
      const initial = (await repository.listFolders())[0]!;
      const remote = { ...initial, id: "remote-folder", name: "Remote" };
      storage.setItem(
        storageKey,
        JSON.stringify([{ ...initial, name: "Remote rename" }, remote]),
      );

      await repository.createFolder("Local");
      expect(
        (await repository.listFolders()).map((folder) => folder.name),
      ).toEqual(["Local", "Remote", "Remote rename"]);

      const beforeUpdate = await repository.listFolders();
      storage.setItem(
        storageKey,
        JSON.stringify(
          beforeUpdate.map((folder) =>
            folder.id === initialId
              ? { ...folder, name: "Updated elsewhere" }
              : folder,
          ),
        ),
      );
      await repository.updateFolder(initialId, "Updated locally");
      expect(
        (await repository.listFolders()).map((folder) => folder.name),
      ).toContain("Remote");

      const beforeVisibilityUpdate = await repository.listFolders();
      storage.setItem(
        storageKey,
        JSON.stringify([
          ...beforeVisibilityUpdate,
          { ...initial, id: "remote-folder-two", name: "Remote two" },
        ]),
      );
      await repository.setFolderAdminHidden(initialId, true);

      expect(
        (await repository.listFolders()).find(
          (folder) => folder.id === initialId,
        )?.adminHidden,
      ).toBe(true);
      expect(
        (await repository.listFolders()).some(
          (folder) => folder.id === "remote-folder-two",
        ),
      ).toBe(true);
      expect(request).toHaveBeenCalledTimes(3);
    } finally {
      restore();
    }
  });

  it("rejects persistent character and folder writes when localStorage fails", async () => {
    const { storage, values, restore } = stubLocalStorage();
    const userId = `storage-write-failure-${Date.now()}-${Math.random()}`;

    try {
      const repository = new LocalCharacterRepository(userId);
      const characterId = await repository.saveCharacter(characterData(userId));
      const charactersBefore = await repository.listCharacters();
      const foldersBefore = await repository.listFolders();
      const storageBefore = new Map(values);
      const setItem = vi.spyOn(storage, "setItem").mockImplementation(() => {
        throw new Error("storage quota exceeded");
      });

      await expect(
        repository.updateCharacter(characterId, {
          identity: { ...characterData(userId).identity, name: "Unpersisted" },
        }),
      ).rejects.toThrow("storage quota exceeded");
      await expect(
        repository.createFolder("Unpersisted folder"),
      ).rejects.toThrow("storage quota exceeded");

      expect(await repository.listCharacters()).toEqual(charactersBefore);
      expect(await repository.listFolders()).toEqual(foldersBefore);
      expect(values).toEqual(storageBefore);
      setItem.mockRestore();
    } finally {
      restore();
    }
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
