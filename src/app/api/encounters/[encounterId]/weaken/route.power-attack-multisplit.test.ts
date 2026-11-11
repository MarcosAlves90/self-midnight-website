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

function weakenPower(mode: "multiattack" | "split"): Power {
  const isMultiattack = mode === "multiattack";
  const modifierId = isMultiattack ? "multiataque" : "dividido";
  return {
    id: `weaken-${mode}`,
    name: `Weaken ${mode}`,
    rank: 5,
    descriptors: [],
    modifiers: [
      {
        id: `${mode}-1`,
        modifierId,
        modifier: {
          id: modifierId,
          name: isMultiattack ? "Multiattack" : "Split",
          type: "extra",
          costPerRank: 1,
          description: "",
        },
      },
    ],
    effects: [
      {
        id: "enfraquecer",
        name: "Enfraquecer",
        baseCost: 1,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "perto",
        duration: "instantaneo",
      },
    ],
    effectOptions: {
      enfraquecer: {
        enfraquecerResistencia: "fortitude",
        enfraquecerAlvo: "forca",
      },
    },
  };
}

function sheet(
  id: string,
  userId: string,
  powers: Power[] = [],
  advantages: CharacterDocument["advantages"] = [],
): CharacterDocument {
  return {
    id,
    userId,
    powers,
    advantages,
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
      esquiva: 0,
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
interface Snapshot {
  id: string;
  exists: boolean;
  data: () => object;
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

function fixture(activePenalty?: number, powerAttackAdvantage = false) {
  const actor = sheet(
    "actor-sheet",
    "actor-owner",
    [weakenPower("multiattack"), weakenPower("split")],
    powerAttackAdvantage
      ? [{ id: "power-attack", advantageId: "ataque_poderoso", ranks: 1 }]
      : [],
  );
  const first = sheet("first-sheet", "first-owner");
  const second = sheet("second-sheet", "second-owner");
  let state = createEncounterState("weaken-multisplit-api");
  let session = createSessionState();
  for (const [id, character, initiative] of [
    ["actor-participant", actor, 30],
    ["first-participant", first, 20],
    ["second-participant", second, 10],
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
  if (activePenalty !== undefined) {
    state.participants["actor-participant"].powerAttackManeuver = {
      penalty: activePenalty,
    };
  }
  session = applySessionEvent(session, {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id: "weakened:LUT",
      participantId: "actor-participant",
      traitId: "LUT",
      points: 3,
      maximum: 5,
    },
  }).state;
  session = applySessionEvent(session, {
    type: "apply-temporary-modifier",
    modifier: {
      id: "aid:first",
      participantId: "actor-participant",
      label: "Aid",
      value: 2,
      appliesTo: ["ataque"],
      appliesToDescriptors: ["first-participant"],
      consumption: "next-applicable-check",
      source: "aid",
    },
  }).state;

  const data = {
    adminId: "admin",
    title: "Weaken Multiattack/Split",
    participantUserIds: [actor.userId, first.userId, second.userId],
    state,
    session,
    status: "active",
    version: 1,
  };
  const snapshots = new Map<string, Snapshot>();
  snapshots.set("encounters/weaken-multisplit-api", {
    id: "weaken-multisplit-api",
    exists: true,
    data: () => data,
  });
  for (const character of [actor, first, second]) {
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
  const database = {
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
  return { actor, first, second, data, transaction, database };
}

const multiattackPayload = {
  mode: "multiattack",
  powerId: "weaken-multiattack",
  effectId: "enfraquecer",
  targetIds: ["first-participant", "second-participant"],
  powerAttackPenalty: 2,
};
const splitPayload = {
  mode: "split",
  powerId: "weaken-split",
  effectId: "enfraquecer",
  targetIds: ["first-participant", "second-participant"],
  targetRanks: [3, 4],
  powerAttackPenalty: 2,
};
function execute(input: object, authenticated = true) {
  return POST(
    new Request(
      "http://localhost/api/encounters/weaken-multisplit-api/weaken",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(authenticated ? { Authorization: "Bearer test-token" } : {}),
        },
        body: JSON.stringify(input),
      },
    ),
    { params: Promise.resolve({ encounterId: "weaken-multisplit-api" }) },
  );
}

async function expectCachedWeakenTransactionRetry(
  input: object,
  dice: readonly number[],
  expectedDraws: number,
) {
  const { transaction, database } = fixture();
  const attempts: unknown[] = [];
  database.runTransaction.mockImplementation(async (callback) => {
    attempts.push(await callback(transaction));
    const result = await callback(transaction);
    attempts.push(result);
    return result;
  });
  const random = vi.spyOn(Math, "random");
  for (const value of dice) random.mockReturnValueOnce(value);

  const response = await execute(input);
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(attempts).toHaveLength(2);
  for (const attempt of attempts) {
    expect(attempt).toMatchObject({ summary: body.summary });
  }
  expect(random).toHaveBeenCalledTimes(expectedDraws);
  expect(transaction.update).toHaveBeenCalledTimes(2);
}

beforeEach(() => {
  mocks.verifyIdToken.mockReset();
  mocks.getAdminDb.mockReset();
  mocks.mapFirestoreToCharacter.mockReset();
});
afterEach(() => vi.restoreAllMocks());

describe("authenticated Weaken Multiattack/Split Power Attack", () => {
  it("POST Weaken Multiattack accepts only N and derives attack modifiers from server state", async () => {
    const { transaction } = fixture();
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.99)
      .mockReturnValueOnce(0.99)
      .mockReturnValueOnce(0.5)
      .mockReturnValueOnce(0.5);
    const response = await execute(multiattackPayload);

    expect(response.status).toBe(200);
    expect((await response.json()).summary).toMatchObject({
      mode: "multiattack",
      powerAttackPenalty: 2,
      effectiveWeakenRank: 7,
      attacks: [
        {
          targetId: "first-participant",
          attackTotal: 21,
          resistance: { difficultyClass: 17 },
          lostPoints: 4,
          target: { weakenedMaximum: 7 },
        },
        {
          targetId: "second-participant",
          attackTotal: 19,
          resistance: { difficultyClass: 17 },
          lostPoints: 4,
          target: { weakenedMaximum: 7 },
        },
      ],
    });
    expect(transaction.update).toHaveBeenCalledTimes(1);
    expect(transaction.update.mock.calls[0][1]).toMatchObject({
      version: 2,
      state: {
        participants: {
          "actor-participant": { powerAttackManeuver: { penalty: 2 } },
        },
        actionsByParticipant: { "actor-participant": { standard: 0 } },
      },
      session: {
        participants: {
          "actor-participant": {
            temporaryModifiers: [],
            weakenedTraits: [
              expect.objectContaining({ traitId: "LUT", points: 3 }),
            ],
          },
        },
      },
    });
    expect(random).toHaveBeenCalledTimes(4);
  });

  it("POST Weaken Split allocates R+N once and reuses first-target modifiers for its shared check", async () => {
    const { transaction } = fixture();
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.99)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0);
    const response = await execute(splitPayload);

    expect(response.status).toBe(200);
    expect((await response.json()).summary).toMatchObject({
      mode: "split",
      powerAttackPenalty: 2,
      effectiveWeakenRank: 7,
      targetRanks: [3, 4],
      attacks: [
        {
          targetId: "first-participant",
          rank: 3,
          attackTotal: 23,
          resistance: { difficultyClass: 13 },
        },
        {
          targetId: "second-participant",
          rank: 4,
          attackTotal: 23,
          resistance: { difficultyClass: 14 },
        },
      ],
    });
    expect(transaction.update).toHaveBeenCalledTimes(1);
    expect(transaction.update.mock.calls[0][1]).toMatchObject({
      state: {
        participants: {
          "actor-participant": { powerAttackManeuver: { penalty: 2 } },
        },
      },
      session: {
        participants: { "actor-participant": { temporaryModifiers: [] } },
      },
    });
    expect(random).toHaveBeenCalledTimes(3);
  });

  it("caches Multiattack attack/save dice across transaction retries", async () => {
    await expectCachedWeakenTransactionRetry(
      multiattackPayload,
      [0.99, 0.99, 0, 0],
      4,
    );
  });

  it("caches Split shared-check/save dice across transaction retries", async () => {
    await expectCachedWeakenTransactionRetry(splitPayload, [0.99, 0, 0], 3);
  });

  it("reuses the active Multiattack posture when N is omitted and retains it across a hit and miss", async () => {
    const { second, transaction } = fixture(2);
    second.defenses!.aparar = 30;
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.99)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0.5);
    const response = await execute({
      mode: "multiattack",
      powerId: "weaken-multiattack",
      effectId: "enfraquecer",
      targetIds: ["first-participant", "second-participant"],
    });

    expect(response.status).toBe(200);
    expect((await response.json()).summary).toMatchObject({
      powerAttackPenalty: 2,
      effectiveWeakenRank: 7,
      attacks: [
        { targetId: "first-participant", outcome: "hit", attackTotal: 21 },
        { targetId: "second-participant", outcome: "miss" },
      ],
    });
    expect(transaction.update).toHaveBeenCalledTimes(1);
    expect(transaction.update.mock.calls[0][1]).toMatchObject({
      state: {
        participants: {
          "actor-participant": { powerAttackManeuver: { penalty: 2 } },
        },
      },
    });
    expect(random).toHaveBeenCalledTimes(3);
  });

  it("reuses the active Split posture when N is omitted and requires the R+N allocation", async () => {
    const { transaction } = fixture(2);
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.99)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0);
    const response = await execute({
      mode: "split",
      powerId: "weaken-split",
      effectId: "enfraquecer",
      targetIds: ["first-participant", "second-participant"],
      targetRanks: [3, 4],
    });

    expect(response.status).toBe(200);
    expect((await response.json()).summary).toMatchObject({
      powerAttackPenalty: 2,
      effectiveWeakenRank: 7,
      targetRanks: [3, 4],
    });
    expect(transaction.update.mock.calls[0][1]).toMatchObject({
      state: {
        participants: {
          "actor-participant": { powerAttackManeuver: { penalty: 2 } },
        },
      },
    });
    expect(random).toHaveBeenCalledTimes(3);
  });

  it("rejects a conflicting Multiattack posture before rolling or writing", async () => {
    const { data, transaction } = fixture(2);
    const before = structuredClone(data);
    const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
    const response = await execute({
      ...multiattackPayload,
      powerAttackPenalty: 1,
    });

    expect(response.status).toBe(400);
    expect((await response.json()).message).toMatch(/cannot be changed/i);
    expect(random).not.toHaveBeenCalled();
    expect(transaction.update).not.toHaveBeenCalled();
    expect(data).toEqual(before);
  });

  it("rejects a stale Split allocation under an active posture before rolling or writing", async () => {
    const { data, transaction } = fixture(2);
    const before = structuredClone(data);
    const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
    const response = await execute({
      mode: "split",
      powerId: "weaken-split",
      effectId: "enfraquecer",
      targetIds: ["first-participant", "second-participant"],
      targetRanks: [2, 3],
    });

    expect(response.status).toBe(400);
    expect(random).not.toHaveBeenCalled();
    expect(transaction.update).not.toHaveBeenCalled();
    expect(data).toEqual(before);
  });

  it("rejects N unavailable in the session-derived minimum target check without rolling or writing", async () => {
    const { actor, data, transaction } = fixture(undefined, true);
    const before = structuredClone(data);
    actor.attributes.find((attribute) => attribute.id === "LUT")!.value = 5;
    const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
    const response = await execute({
      ...multiattackPayload,
      powerAttackPenalty: 4,
    });

    expect(response.status).toBe(400);
    expect((await response.json()).message).toMatch(/Power Attack/i);
    expect(random).not.toHaveBeenCalled();
    expect(transaction.update).not.toHaveBeenCalled();
    expect(data).toEqual(before);
  });

  it("rejects client-supplied attack modifiers before rolls and writes", async () => {
    const { data, transaction } = fixture();
    const before = structuredClone(data);
    const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
    const response = await execute({
      ...multiattackPayload,
      attackModifiers: [{ label: "Injected", value: 99 }],
    });

    expect(response.status).toBe(400);
    expect(random).not.toHaveBeenCalled();
    expect(transaction.update).not.toHaveBeenCalled();
    expect(data).toEqual(before);
  });
});
