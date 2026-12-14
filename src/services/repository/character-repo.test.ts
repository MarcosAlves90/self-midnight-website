import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CharacterImportPlan } from "@/lib/character-exchange";
import type { Power } from "@/modules/powers/domain/types";

const firestore = vi.hoisted(() => {
  let nextId = 0;
  let rejectUndefined = false;
  let existingCharacterData: Record<string, unknown> | null = null;
  const characterWrites: Array<{
    ref: { id: string };
    payload: Record<string, unknown>;
  }> = [];
  const writeCharacter = vi.fn(
    (ref: { id: string }, payload: Record<string, unknown>) => {
      characterWrites.push({ ref, payload });
    },
  );
  const setDoc = vi.fn(
    (ref: { id: string }, payload: Record<string, unknown>) => {
      writeCharacter(ref, payload);
    },
  );
  const getTransactionSnapshot = vi.fn(async () => ({
    exists: () => existingCharacterData !== null,
    data: () => existingCharacterData ?? undefined,
    id: "existing-character",
  }));
  const runTransaction = vi.fn(
    async (
      _db: unknown,
      callback: (transaction: {
        get: typeof getTransactionSnapshot;
        set: typeof writeCharacter;
        update: typeof writeCharacter;
      }) => Promise<unknown>,
    ) =>
      callback({
        get: getTransactionSnapshot,
        set: writeCharacter,
        update: writeCharacter,
      }),
  );
  const writes: Array<{
    ref: { id: string };
    payload: Record<string, unknown>;
  }> = [];
  let writesAtCommit: Array<{
    ref: { id: string };
    payload: Record<string, unknown>;
  }> = [];
  const set = vi.fn((ref: { id: string }, payload: Record<string, unknown>) => {
    if (rejectUndefined && containsUndefined(payload)) {
      throw new Error("Firestore rejects nested undefined");
    }
    writes.push({ ref, payload });
  });
  const commit = vi.fn(async () => {
    writesAtCommit = [...writes];
  });

  return {
    collection: vi.fn((...path: unknown[]) => ({ path })),
    doc: vi.fn((_parent: unknown, ...path: string[]) => ({
      id: path.at(-1) ?? `generated-${++nextId}`,
    })),
    writeBatch: vi.fn(() => ({ set, commit })),
    characterWrites,
    runTransaction,
    setDoc,
    set,
    commit,
    get writesAtCommit() {
      return writesAtCommit;
    },
    reset() {
      nextId = 0;
      rejectUndefined = false;
      existingCharacterData = null;
      characterWrites.length = 0;
      writes.length = 0;
      writesAtCommit = [];
      vi.clearAllMocks();
    },
    setRejectUndefined(value: boolean) {
      rejectUndefined = value;
    },
    setExistingCharacter(data: Record<string, unknown>) {
      existingCharacterData = data;
    },
  };

  function containsUndefined(value: unknown): boolean {
    if (value === undefined) return true;
    if (Array.isArray(value)) return value.some(containsUndefined);
    if (!value || typeof value !== "object") return false;
    return Object.values(value).some(containsUndefined);
  }
});

vi.mock("@/lib/firebase", () => ({ db: {} }));
vi.mock("firebase/firestore", () => ({
  collection: firestore.collection,
  deleteDoc: vi.fn(),
  doc: firestore.doc,
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  limit: vi.fn(),
  onSnapshot: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn(),
  runTransaction: firestore.runTransaction,
  serverTimestamp: () => "server-time",
  setDoc: firestore.setDoc,
  updateDoc: vi.fn(),
  writeBatch: firestore.writeBatch,
}));

import { FirebaseCharacterRepository } from "./character-repo";

function importPlan(): CharacterImportPlan {
  return {
    folders: [
      { key: "root", name: "Root", parentKey: null },
      { key: "child", name: "Child", parentKey: "root" },
    ],
    characters: [
      {
        folderKey: "child",
        data: {
          identity: {
            name: "Civil",
            heroName: "Hero",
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
            profileImage: "https://images.example/hero.png",
            imagePosition: 42,
            history: "",
            complications: [],
          },
          attributes: [],
          skills: [],
          powers: [importedPower()],
          advantages: [
            {
              id: "advantage-1",
              advantageId: "campanha:contato_real",
              ranks: 1,
              extension: "campanha",
              notes: "Contato da campanha",
              customRule: true,
            },
          ],
          exchangeUnknown: { preserved: true },
          status: { powerLevel: 10, extraPoints: 0 },
          defenses: {
            aparar: 0,
            esquiva: 0,
            fortitude: 0,
            resistencia: 0,
            vontade: 0,
          },
          customDescriptors: [],
        },
      },
    ],
  };
}

function importedPower(): Power {
  return {
    id: "external-power",
    name: "Imported Power",
    rank: 3,
    descriptors: [],
    image: {
      url: "https://images.example/power.png",
      publicId: "power-image",
    },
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

describe("FirebaseCharacterRepository character-pack imports", () => {
  beforeEach(() => firestore.reset());

  it("preserves server-awarded Power Points when saving an existing character", async () => {
    const character = importPlan().characters[0];
    const data = {
      ...character.data,
      userId: "target-user",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      version: 1,
    };
    Object.assign(data, { awardedPowerPoints: 999 });
    firestore.setExistingCharacter({ awardedPowerPoints: 7 });

    await new FirebaseCharacterRepository("target-user").saveCharacter(
      data,
      "existing-character",
    );

    expect(firestore.characterWrites).toHaveLength(1);
    expect(firestore.characterWrites[0]?.payload.awardedPowerPoints).toBe(7);
  });

  it("imports powers without alternatives without writing nested undefined values", async () => {
    const plan = importPlan();
    delete (plan.characters[0].data.powers[0] as Power).alternatives;
    firestore.setRejectUndefined(true);

    const result = await new FirebaseCharacterRepository(
      "target-user",
    ).importCharacterPack(plan);
    const character = firestore.writesAtCommit.find(
      ({ payload }) => payload.identity !== undefined,
    );
    const power = (character?.payload.powers as Power[])[0];

    expect(result.characterIds).toHaveLength(1);
    expect(firestore.commit).toHaveBeenCalledOnce();
    expect(power).not.toHaveProperty("alternatives");
  });

  it("writes canonical rule identities and remapped attack references", async () => {
    const plan = importPlan();
    const power = plan.characters[0].data.powers[0];
    power.effects[0] = { ...power.effects[0], id: "dano", category: "ataque" };
    power.effectOptions = { dano: { rank: 2 } };
    power.modifiers[0] = {
      ...power.modifiers[0],
      modifierId: "area",
      appliesTo: ["dano"],
      modifier: { ...power.modifiers[0].modifier, id: "area", appliesTo: ["dano"] },
    };
    plan.characters[0].data.advantages = [{
      id: "critical", advantageId: "critico_aprimorado", ranks: 2,
      improvedCriticalAttack: { powerId: power.id, effectId: "dano" },
    }];
    firestore.setRejectUndefined(true);
    await new FirebaseCharacterRepository("target-user").importCharacterPack(plan);
    const payload = firestore.writesAtCommit.find(({ payload }) => payload.powers)?.payload;
    const saved = (payload?.powers as Power[])[0];

    expect(saved.id).not.toBe(power.id);
    expect(saved.effects[0].id).toBe("dano");
    expect(saved.modifiers[0].modifierId).toBe("area");
    expect(saved.modifiers[0].id).not.toBe(power.modifiers[0].id);
    expect(saved.modifiers[0].appliesTo).toEqual(["dano"]);
    expect(payload?.advantages).toMatchObject([{
      improvedCriticalAttack: { powerId: saved.id, effectId: "dano" },
    }]);
  });

  it("prepares every write before one commit and persists only portable character data", async () => {
    const plan = importPlan();
    const sourceCreatedAt = new Date("2000-01-01T00:00:00.000Z");
    Object.assign(plan.characters[0].data, {
      id: "external-character",
      userId: "external-user",
      createdAt: sourceCreatedAt,
      updatedAt: sourceCreatedAt,
      version: 99,
      adminHidden: true,
    });
    Object.assign(
      plan.characters[0].data.identity as unknown as Record<string, unknown>,
      {
        runtimeMetadata: "do-not-persist",
      },
    );

    const result = await new FirebaseCharacterRepository(
      "target-user",
    ).importCharacterPack(plan);

    expect(firestore.commit).toHaveBeenCalledOnce();
    expect(firestore.writesAtCommit).toHaveLength(3);
    expect(firestore.set).toHaveBeenCalledTimes(3);
    const root = firestore.writesAtCommit.find(
      ({ payload }) => payload.name === "Root",
    );
    const child = firestore.writesAtCommit.find(
      ({ payload }) => payload.name === "Child",
    );
    const character = firestore.writesAtCommit.find(
      ({ payload }) =>
        (payload.identity as { heroName?: string } | undefined)?.heroName ===
        "Hero",
    );

    expect(child?.payload.parentId).toBe(root?.ref.id);
    expect(result.folderIds).toEqual({
      root: root?.ref.id,
      child: child?.ref.id,
    });
    expect(character?.payload).toMatchObject({
      id: result.characterIds[0],
      userId: "target-user",
      version: 1,
      adminHidden: false,
      folderId: child?.ref.id,
      identity: {
        profileImage: "https://images.example/hero.png",
        imagePosition: 42,
      },
      exchangeUnknown: { preserved: true },
    });
    expect(character?.payload.advantages).toEqual([
      {
        id: "advantage-1",
        advantageId: "campanha:contato_real",
        ranks: 1,
        extension: "campanha",
        notes: "Contato da campanha",
        customRule: true,
      },
    ]);
    expect(character?.payload.createdAt).not.toBe(sourceCreatedAt);
    expect(character?.payload).not.toHaveProperty("runtimeMetadata");
    expect(character?.payload.identity).not.toHaveProperty("runtimeMetadata");
    const powers = character?.payload.powers as Power[];
    const power = powers[0];
    const alternative = power.alternatives?.[0];
    const effectId = power.effects[0].id;
    const alternativeEffectId = alternative?.effects[0].id;
    expect(power.id).not.toBe("external-power");
    expect(effectId).not.toBe("external-effect");
    expect(power.effectOptions).toEqual({ [effectId]: { rank: 2 } });
    expect(power.modifiers[0].id).not.toBe("external-instance");
    expect(power.modifiers[0].modifierId).not.toBe("external-modifier");
    expect(power.modifiers[0].modifier.id).toBe(power.modifiers[0].modifierId);
    expect(power.modifiers[0].appliesTo).toEqual([effectId]);
    expect(power.modifiers[0].modifier.appliesTo).toEqual([effectId]);
    expect(power.image).toBeUndefined();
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

  it.each([
    [
      "folder",
      {
        folders: [{ key: "child", name: "Child", parentKey: "missing" }],
        characters: [],
      },
    ],
    [
      "character",
      {
        folders: [],
        characters: [{ ...importPlan().characters[0], folderKey: "missing" }],
      },
    ],
  ] satisfies Array<[string, CharacterImportPlan]>)(
    "does not commit an invalid %s mapping",
    async (_kind, plan) => {
      await expect(
        new FirebaseCharacterRepository("target-user").importCharacterPack(
          plan,
        ),
      ).rejects.toThrow("Invalid import plan");

      expect(firestore.writeBatch).not.toHaveBeenCalled();
      expect(firestore.commit).not.toHaveBeenCalled();
    },
  );
});

it("allows ordinary rollback edits without silently writing stale manual defense bonuses", async () => {
  firestore.reset();
  vi.stubEnv("NEXT_PUBLIC_MANUAL_DEFENSE_BONUSES_ENABLED", "false");
  try {
    const data = importPlan().characters[0].data;
    const ranks = { aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0 };
    const stored = { ...ranks, manualBonuses: { resistencia: 2 } };
    firestore.setExistingCharacter({ ...data, userId: "viewer", version: 8, defenses: stored });
    const repository = new FirebaseCharacterRepository("viewer");

    await expect(repository.updateCharacter("existing-character", { defenses: { ...stored, aparar: 1 } }, {
      baseVersion: 8,
    })).resolves.toEqual({ success: true, newVersion: 9 });
    expect(firestore.characterWrites.at(-1)?.payload.defenses).toEqual({ ...stored, aparar: 1 });

    await repository.patchCharacter("existing-character", { defenses: { ...ranks, esquiva: 2 } });
    expect(firestore.characterWrites.at(-1)?.payload.defenses).toEqual({ ...stored, esquiva: 2 });

    for (const manualBonuses of [{}, { resistencia: 1 }, { resistencia: 2, vontade: 1 }]) {
      await expect(repository.updateCharacter("existing-character", { defenses: { ...ranks, manualBonuses } }))
        .rejects.toThrow(/não está disponível/);
    }
    await expect(repository.updateCharacter("existing-character", { defenses: { ...ranks, manualBonuses: {} } }, {
      baseVersion: 7,
    })).resolves.toMatchObject({ success: false, conflict: { defenses: stored } });
    expect(firestore.characterWrites).toHaveLength(2);

    await repository.saveCharacter({ ...data, userId: "viewer", createdAt: new Date(0), updatedAt: new Date(0), version: 8,
      defenses: { ...ranks, vontade: 1 } }, "existing-character");
    expect(firestore.characterWrites.at(-1)?.payload.defenses).toEqual({ ...stored, vontade: 1 });

    vi.stubEnv("NEXT_PUBLIC_MANUAL_DEFENSE_BONUSES_ENABLED", "true");
    await expect(repository.updateCharacter("existing-character", { defenses: { ...ranks, manualBonuses: {} } }, {
      baseVersion: 8,
    })).resolves.toEqual({ success: true, newVersion: 9 });
    expect(firestore.characterWrites.at(-1)?.payload.defenses).toEqual({ ...ranks, manualBonuses: {} });
  } finally {
    vi.unstubAllEnvs();
  }
});

it("replaces an existing Firebase sheet without erasing trusted copy lineage", async () => {
  firestore.reset();
  const data = importPlan().characters[0].data;
  const id = "existing-character";
  const origin = { assetId: "catalog-asset", source: { id: "midnight-field-beacon", version: 1 } };
  const asset = { id: origin.assetId, kind: "equipment" as const, name: "Teste", pointCost: 1 };
  firestore.setExistingCharacter({ ...data, userId: "viewer", version: 8, assets: [asset], catalogAssetOrigins: [origin] });
  const repository = new FirebaseCharacterRepository("viewer");
  await repository.saveCharacter({ ...data, userId: "viewer", createdAt: new Date(0), updatedAt: new Date(0),
    version: 8, assets: [{ ...asset, name: "Editado sem o recibo" }] }, id);
  expect(firestore.characterWrites.at(-1)?.payload).toMatchObject({
    catalogAssetOrigins: [origin], assets: [{ ...asset, name: "Editado sem o recibo" }], version: 9,
  });
});

it("takes the stored appearance rather than the replacement snapshot's appearance on a full save", async () => {
  firestore.reset();
  const data = importPlan().characters[0].data;
  firestore.setExistingCharacter({ ...data, userId: "viewer", version: 8, cardAppearance: "preserve existing version" });
  const repository = new FirebaseCharacterRepository("viewer");
  const snapshot = {
    ...data, userId: "viewer", createdAt: new Date(0), updatedAt: new Date(0), version: 8,
    cardAppearance: "from an ordinary replacement",
  };
  await repository.saveCharacter(snapshot, "existing-character");
  expect(firestore.characterWrites.at(-1)?.payload).toMatchObject({
    cardAppearance: "preserve existing version", version: 9,
  });
});

it("omits appearance from a generic hosted pack plan without dropping unrelated portable fields", async () => {
  firestore.reset();
  const plan = importPlan();
  Object.assign(plan.characters[0].data, { cardAppearance: "not part of pack import", futureLabel: "keep" });
  await new FirebaseCharacterRepository("target-user").importCharacterPack(plan);
  const stored = firestore.writesAtCommit.find(({ payload }) => payload.identity)?.payload;
  expect(stored).toMatchObject({ futureLabel: "keep" });
  expect(stored).not.toHaveProperty("cardAppearance");
});
