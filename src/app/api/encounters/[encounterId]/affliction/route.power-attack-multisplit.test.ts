import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";

const mocks = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  getAdminDb: vi.fn(),
  mapFirestoreToCharacter: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => ({
  verifyIdToken: mocks.verifyIdToken,
  getAdminDb: mocks.getAdminDb,
}));
vi.mock("@/lib/mappers/character-mapper", () => ({
  mapFirestoreToCharacter: mocks.mapFirestoreToCharacter,
}));
import { POST } from "./route";

function afflictionPower(mode: "multiattack" | "split"): Power {
  const modifierId = mode === "multiattack" ? "multiataque" : "dividido";
  return {
    id: `affliction-${mode}`,
    name: `Aflição ${mode}`,
    rank: 5,
    descriptors: ["mental"],
    modifiers: [
      {
        id: `${modifierId}-1`,
        modifierId,
        modifier: {
          id: modifierId,
          name: modifierId,
          type: "extra",
          costPerRank: 1,
          isFlat: mode === "split",
          description: "Ação múltipla de Aflição.",
        },
      },
    ],
    effects: [
      {
        id: "aflicao",
        name: "Aflição",
        baseCost: 1,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "distancia",
        duration: "instantaneo",
      },
    ],
    effectOptions: {
      aflicao: {
        aflicaoResistencia: "vontade",
        aflicaoGrau1: "tonto",
        aflicaoGrau2: "atordoado",
        aflicaoGrau3: "incapacitado",
      },
    },
  };
}

function sheet(
  id: string,
  userId: string,
  power?: Power,
  dodge = 0,
): CharacterDocument {
  return {
    id,
    userId,
    powers: power ? [power] : [],
    advantages: [],
    skills: [],
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: {
      name: userId,
      heroName: userId,
    } as CharacterDocument["identity"],
    attributes: [
      ["FOR", 1],
      ["VIG", 2],
      ["AGI", 3],
      ["DES", 4],
      ["LUT", 5],
      ["INT", 0],
      ["PRO", 1],
      ["PRE", 0],
    ].map(([key, value]) => ({
      id: String(key),
      name: String(key),
      abbreviation: String(key),
      color: "",
      value: Number(value),
      type: "attribute" as const,
    })),
    defenses: {
      aparar: 0,
      esquiva: dodge,
      fortitude: 0,
      resistencia: 0,
      vontade: 0,
    },
    status: { powerLevel: 10, extraPoints: 0 },
    customDescriptors: [],
  };
}

interface Reference {
  path: string;
  id: string;
  collection: (name: string) => { doc: (id: string) => Reference };
}
function collection(path: string): { doc: (id: string) => Reference } {
  return {
    doc: (id) => ({
      path: `${path}/${id}`,
      id,
      collection: (name) => collection(`${path}/${id}/${name}`),
    }),
  };
}

function fixture(mode: "multiattack" | "split") {
  const actor = sheet("actor-sheet", "actor-owner", afflictionPower(mode));
  const targets = [
    sheet(
      "target-1-sheet",
      "target-1-owner",
      undefined,
      mode === "multiattack" ? 20 : 0,
    ),
    sheet("target-2-sheet", "target-2-owner", undefined, 0),
  ];
  let state = createEncounterState("affliction-multisplit-api");
  let session = createSessionState();
  for (const [id, character, initiative] of [
    ["actor-participant", actor, 30],
    ["target-1", targets[0], 20],
    ["target-2", targets[1], 10],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id,
        userId: character.userId,
        characterId: character.id,
        label: id,
        initiative,
      },
    }).state;
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  state = applyEncounterEvent(state, { type: "start-encounter" }).state;
  session = applySessionEvent(session, {
    type: "apply-temporary-modifier",
    modifier: {
      id: "aid:actor:target-1:api",
      participantId: "actor-participant",
      label: "Aid",
      value: 2,
      appliesTo: ["ataque"],
      appliesToDescriptors: ["target-1"],
      consumption: "next-applicable-check",
      source: "aid",
    },
  }).state;
  const data = {
    adminId: "admin",
    title: "Affliction Multi/Split API",
    participantUserIds: [
      actor.userId,
      ...targets.map((target) => target.userId),
    ],
    state,
    session,
    status: "active",
    version: 1,
  };
  const snapshots = new Map<
    string,
    { id: string; exists: boolean; data: () => object }
  >();
  snapshots.set("encounters/affliction-multisplit-api", {
    id: "affliction-multisplit-api",
    exists: true,
    data: () => data,
  });
  for (const character of [actor, ...targets]) {
    snapshots.set(`users/${character.userId}/characters/${character.id}`, {
      id: character.id,
      exists: true,
      data: () => character,
    });
  }
  const transaction = {
    get: vi.fn(
      async (reference: Reference) =>
        snapshots.get(reference.path) ?? {
          id: reference.id,
          exists: false,
          data: () => ({}),
        },
    ),
    update: vi.fn(),
  };
  const database: any = {
    collection,
    runTransaction: vi.fn(
      async (callback: (tx: typeof transaction) => Promise<unknown>) =>
        callback(transaction),
    ),
  };
  mocks.verifyIdToken.mockResolvedValue({ uid: actor.userId });
  mocks.getAdminDb.mockReturnValue(database);
  mocks.mapFirestoreToCharacter.mockImplementation(
    (_id: string, stored: CharacterDocument) => stored,
  );
  return { data, transaction, database };
}

function execute(input: object) {
  return POST(
    new Request(
      "http://localhost/api/encounters/affliction-multisplit-api/affliction",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer test-token",
        },
        body: JSON.stringify(input),
      },
    ),
    { params: Promise.resolve({ encounterId: "affliction-multisplit-api" }) },
  );
}

beforeEach(() => {
  mocks.verifyIdToken.mockReset();
  mocks.getAdminDb.mockReset();
  mocks.mapFirestoreToCharacter.mockReset();
});
afterEach(() => vi.restoreAllMocks());

describe("authenticated Affliction Multiattack/Split Power Attack POST", () => {
  it("accepts N, derives modifiers and persists each target result", async () => {
    const { transaction } = fixture("multiattack");
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.55)
      .mockReturnValueOnce(0.99)
      .mockReturnValueOnce(0.35);
    const response = await execute({
      mode: "multiattack",
      powerId: "affliction-multiattack",
      effectId: "aflicao",
      targetIds: ["target-1", "target-2"],
      powerAttackPenalty: 1,
    });

    expect(response.status).toBe(200);
    expect((await response.json()).summary).toMatchObject({
      mode: "multiattack",
      powerAttackPenalty: 1,
      effectiveAfflictionRank: 6,
      attacks: [
        { targetId: "target-1", outcome: "miss", attackTotal: 15 },
        {
          targetId: "target-2",
          outcome: "hit",
          attackTotal: 21,
          resistance: { difficultyClass: 16, outcome: "failed" },
        },
      ],
    });
    expect(transaction.update).toHaveBeenCalledTimes(1);
    expect(transaction.update.mock.calls[0][1]).toMatchObject({
      version: 2,
      state: {
        participants: {
          "actor-participant": { powerAttackManeuver: { penalty: 1 } },
        },
        actionsByParticipant: {
          "actor-participant": { standard: 0 },
        },
      },
      session: {
        participants: { "actor-participant": { temporaryModifiers: [] } },
      },
    });
    expect(random).toHaveBeenCalledTimes(3);
  });

  it("applies one R+N budget before allocating Affliction Split ranks", async () => {
    const { transaction } = fixture("split");
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.99)
      .mockReturnValueOnce(0.05)
      .mockReturnValueOnce(0.05);
    const response = await execute({
      mode: "split",
      powerId: "affliction-split",
      effectId: "aflicao",
      targetIds: ["target-1", "target-2"],
      targetRanks: [3, 4],
      powerAttackPenalty: 2,
    });

    expect(response.status).toBe(200);
    expect((await response.json()).summary).toMatchObject({
      mode: "split",
      powerAttackPenalty: 2,
      effectiveAfflictionRank: 7,
      targetRanks: [3, 4],
      attacks: [
        { targetId: "target-1", rank: 3, resistance: { difficultyClass: 13 } },
        { targetId: "target-2", rank: 4, resistance: { difficultyClass: 14 } },
      ],
    });
    expect(transaction.update).toHaveBeenCalledTimes(1);
    expect(random).toHaveBeenCalledTimes(3);
  });

  it("reuses the lazy d20 sequence across Affliction Split transaction retries", async () => {
    const { transaction, database } = fixture("split");
    const attempts: Array<{ summary: unknown }> = [];
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.99)
      .mockReturnValueOnce(0.05)
      .mockReturnValueOnce(0.05);
    database.runTransaction.mockImplementation(
      async (
        callback: (tx: typeof transaction) => Promise<{ summary: unknown }>,
      ) => {
        attempts.push(await callback(transaction));
        const result = await callback(transaction);
        attempts.push(result);
        return result;
      },
    );

    const response = await execute({
      mode: "split",
      powerId: "affliction-split",
      effectId: "aflicao",
      targetIds: ["target-1", "target-2"],
      targetRanks: [3, 4],
      powerAttackPenalty: 2,
    });

    expect(response.status).toBe(200);
    expect(attempts).toHaveLength(2);
    expect(attempts[0].summary).toEqual(attempts[1].summary);
    expect(random).toHaveBeenCalledTimes(3);
    expect(transaction.update).toHaveBeenCalledTimes(2);
  });

  it("rejects invalid Split allocation without drawing d20 or writing encounter state", async () => {
    const { transaction } = fixture("split");
    const random = vi.spyOn(Math, "random").mockReturnValue(0.55);

    const response = await execute({
      mode: "split",
      powerId: "affliction-split",
      effectId: "aflicao",
      targetIds: ["target-1", "target-2"],
      targetRanks: [2, 2],
      powerAttackPenalty: 2,
    });

    expect(response.status).toBe(400);
    expect(transaction.update).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();
  });

  it("reuses the lazy d20 sequence across transaction retries", async () => {
    const { transaction, database } = fixture("multiattack");
    const attempts: Array<{ summary: unknown }> = [];
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.55)
      .mockReturnValueOnce(0.99)
      .mockReturnValueOnce(0.35);
    database.runTransaction.mockImplementation(
      async (
        callback: (tx: typeof transaction) => Promise<{ summary: unknown }>,
      ) => {
        attempts.push(await callback(transaction));
        const result = await callback(transaction);
        attempts.push(result);
        return result;
      },
    );
    const response = await execute({
      mode: "multiattack",
      powerId: "affliction-multiattack",
      effectId: "aflicao",
      targetIds: ["target-1", "target-2"],
      powerAttackPenalty: 1,
    });
    expect(response.status).toBe(200);
    expect(attempts).toHaveLength(2);
    expect(attempts[0].summary).toEqual(attempts[1].summary);
    expect(random).toHaveBeenCalledTimes(3);
    expect(transaction.update).toHaveBeenCalledTimes(2);
  });

  it("rejects arbitrary client mechanics and invalid N before reads, rolls or writes", async () => {
    fixture("multiattack");
    const random = vi.spyOn(Math, "random").mockReturnValue(0.55);
    const base = {
      mode: "multiattack",
      powerId: "affliction-multiattack",
      effectId: "aflicao",
      targetIds: ["target-1", "target-2"],
    };
    for (const input of [
      { ...base, powerAttackPenalty: 6 },
      { ...base, effectiveAfflictionRank: 99 },
      { ...base, attackModifiers: [{ value: 99 }] },
    ]) {
      expect((await execute(input)).status).toBe(400);
    }
    expect(mocks.getAdminDb).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();
  });
});
