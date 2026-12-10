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
import { GET, POST } from "./route";

function weakenPower(): Power {
  return {
    id: "drain",
    name: "Dreno de força",
    rank: 5,
    descriptors: [],
    modifiers: [],
    effects: [
      {
        id: "enfraquecer",
        name: "Enfraquecer",
        baseCost: 1,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "distancia",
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
): CharacterDocument {
  return {
    id,
    userId,
    powers,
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
      esquiva: 0,
      fortitude: 0,
      resistencia: 0,
      vontade: 0,
    },
    status: { powerLevel: 10, extraPoints: 0 },
    customDescriptors: [],
  };
}
interface Snapshot {
  id: string;
  exists: boolean;
  data: () => object;
}
interface Reference {
  path: string;
  id: string;
  collection: (name: string) => { doc: (id: string) => Reference };
  get: () => Promise<Snapshot>;
}
function collection(
  path: string,
  snapshots: Map<string, Snapshot>,
): { doc: (id: string) => Reference } {
  return {
    doc: (id) => ({
      path: `${path}/${id}`,
      id,
      collection: (name) => collection(`${path}/${id}/${name}`, snapshots),
      get: async () =>
        snapshots.get(`${path}/${id}`) ?? {
          id,
          exists: false,
          data: () => ({}),
        },
    }),
  };
}
function fixture(activePenalty?: number) {
  const actor = sheet("actor-sheet", "actor-owner", [weakenPower()]);
  const target = sheet("target-sheet", "target-owner");
  let state = createEncounterState("weaken-api"),
    session = createSessionState();
  for (const [id, character, initiative] of [
    ["actor-participant", actor, 30],
    ["target-participant", target, 20],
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
  if (activePenalty !== undefined)
    state.participants["actor-participant"].powerAttackManeuver = {
      penalty: activePenalty,
    };
  const data = {
    adminId: "admin",
    title: "Weaken API",
    participantUserIds: [actor.userId, target.userId],
    state,
    session,
    status: "active",
    version: 1,
  };
  const snapshots = new Map<string, Snapshot>();
  snapshots.set("encounters/weaken-api", {
    id: "weaken-api",
    exists: true,
    data: () => data,
  });
  for (const character of [actor, target])
    snapshots.set(`users/${character.userId}/characters/${character.id}`, {
      id: character.id,
      exists: true,
      data: () => character,
    });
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
    collection: (name: string) => collection(name, snapshots),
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
  return { actor, target, data, transaction, database };
}
const payload = {
  powerId: "drain",
  effectId: "enfraquecer",
  targetId: "target-participant",
  powerAttackPenalty: 2,
};
const legacyPayload = {
  powerId: "drain",
  effectId: "enfraquecer",
  targetId: "target-participant",
};
function execute(input: object = payload, authenticated = true) {
  return POST(
    new Request("http://localhost/api/encounters/weaken-api/weaken", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authenticated ? { Authorization: "Bearer test-token" } : {}),
      },
      body: JSON.stringify(input),
    }),
    { params: Promise.resolve({ encounterId: "weaken-api" }) },
  );
}
function withAid(data: ReturnType<typeof fixture>["data"]) {
  data.session = applySessionEvent(data.session, {
    type: "apply-temporary-modifier",
    modifier: {
      id: "aid:actor-participant:target-participant",
      participantId: "actor-participant",
      label: "Auxílio",
      value: 2,
      appliesTo: ["ataque"],
      appliesToDescriptors: ["target-participant"],
      consumption: "next-applicable-check",
      source: "aid",
    },
  }).state;
}
beforeEach(() => {
  mocks.verifyIdToken.mockReset();
  mocks.getAdminDb.mockReset();
  mocks.mapFirestoreToCharacter.mockReset();
});
afterEach(() => vi.restoreAllMocks());

it("offers a versioned routine attack only against a real minion and rolls only resistance", async () => {
  const { data, transaction } = fixture();
  const attempt = { ...payload, powerAttackPenalty: 0, minionRoutineVersion: 1 };
  const die = vi.spyOn(Math, "random").mockReturnValue(0.35);
  expect((await execute(attempt)).status).toBe(400);
  expect((await execute({ ...attempt, minionRoutineVersion: 2 })).status).toBe(409);
  expect((await execute({ ...attempt, powerAttackPenalty: 2 })).status).toBe(400);
  expect(transaction.update).not.toHaveBeenCalled();
  expect(die).not.toHaveBeenCalled();
  data.state.minionParticipantIds = ["target-participant"];
  const result = await execute(attempt);
  expect(result.status, await result.clone().text()).toBe(200);
  expect((await result.json()).summary).toMatchObject({ outcome: "hit", attackTotal: 14 });
  expect(die).toHaveBeenCalledTimes(1);
  expect(transaction.update).toHaveBeenCalledTimes(1);
});


describe("authenticated direct Weaken Power Attack", () => {
  it("persists the server-derived tradeoff, transient loss and standard action", async () => {
    const { transaction, actor, data } = fixture();
    const before = structuredClone({ actor, data });
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.55)
      .mockReturnValueOnce(0.35);
    const response = await execute();
    expect(response.status).toBe(200);
    expect((await response.json()).summary).toMatchObject({
      powerAttackPenalty: 2,
      effectiveWeakenRank: 7,
      attackTotal: 12 + 4 - 2,
      resistance: { difficultyClass: 17, total: 8 + 2 },
      lostPoints: 7,
      target: { weakenedPoints: 7, weakenedMaximum: 7 },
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
          "target-participant": {
            weakenedTraits: [
              expect.objectContaining({ points: 7, maximum: 7 }),
            ],
          },
        },
      },
    });
    expect(random).toHaveBeenCalledTimes(2);
    expect({ actor, data }).toEqual(before);
  });

  it("caps authenticated defense-target Weaken loss to purchased investment", async () => {
    const { actor, target, transaction } = fixture();
    const options = actor.powers[0].effectOptions ?? {};
    actor.powers[0].effectOptions = {
      ...options,
      enfraquecer: {
        enfraquecerResistencia: "fortitude",
        enfraquecerAlvo: "esquiva",
      },
    };
    target.defenses = {
      aparar: target.defenses?.aparar ?? 0,
      esquiva: 2,
      fortitude: target.defenses?.fortitude ?? 0,
      resistencia: target.defenses?.resistencia ?? 0,
      vontade: target.defenses?.vontade ?? 0,
    };
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.65)
      .mockReturnValueOnce(0);

    const response = await execute();
    expect(response.status).toBe(200);
    expect((await response.json()).summary).toMatchObject({
      powerAttackPenalty: 2,
      effectiveWeakenRank: 7,
      lostPoints: 2,
      target: { traitId: "esquiva", weakenedPoints: 2, weakenedMaximum: 7 },
    });
    expect(transaction.update.mock.calls[0][1]).toMatchObject({
      session: {
        participants: {
          "target-participant": {
            weakenedTraits: [
              expect.objectContaining({
                traitId: "esquiva",
                points: 2,
                maximum: 7,
              }),
            ],
          },
        },
      },
    });
    expect(random).toHaveBeenCalledTimes(2);
  });

  it("rejects N2 when one lost PP has already reduced the attack ability rank", async () => {
    const { actor, data, transaction } = fixture();
    actor.attributes.find((attribute) => attribute.id === "DES")!.value = 2;
    data.session = applySessionEvent(data.session, {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "partial-DES",
        participantId: "actor-participant",
        traitId: "DES",
        points: 1,
        maximum: 6,
      },
    }).state;
    const before = structuredClone(data);
    const random = vi.spyOn(Math, "random").mockReturnValue(0.55);
    expect((await execute()).status).toBe(400);
    expect(random).not.toHaveBeenCalled();
    expect(transaction.update).not.toHaveBeenCalled();
    expect(data).toEqual(before);
  });

  it("uses the same one-PP projection for API eligibility, roll and raw storage", async () => {
    const { actor, target, data, transaction } = fixture();
    actor.attributes.find((attribute) => attribute.id === "DES")!.value = 2;
    target.attributes.find((attribute) => attribute.id === "AGI")!.value = 0;
    data.session = applySessionEvent(data.session, {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "partial-DES",
        participantId: "actor-participant",
        traitId: "DES",
        points: 1,
        maximum: 6,
      },
    }).state;
    const before = structuredClone(data);
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.55)
      .mockReturnValueOnce(0);
    const response = await execute({ ...payload, powerAttackPenalty: 1 });
    expect(response.status).toBe(200);
    expect((await response.json()).summary).toMatchObject({
      powerAttackPenalty: 1,
      effectiveWeakenRank: 6,
      attackTotal: 12,
      lostPoints: 6,
    });
    expect(transaction.update.mock.calls[0][1]).toMatchObject({
      session: {
        participants: {
          "actor-participant": {
            weakenedTraits: [
              expect.objectContaining({ points: 1, maximum: 6 }),
            ],
          },
          "target-participant": {
            weakenedTraits: [
              expect.objectContaining({ points: 6, maximum: 6 }),
            ],
          },
        },
      },
    });
    expect(random).toHaveBeenCalledTimes(2);
    expect(data).toEqual(before);
  });

  it("counts three lost PP as two ranks and target-scoped Aid only once", async () => {
    const { actor, data, transaction } = fixture();
    actor.attributes.find((attribute) => attribute.id === "DES")!.value = 2;
    data.session = applySessionEvent(data.session, {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "weak-DES",
        participantId: "actor-participant",
        traitId: "DES",
        points: 3,
        maximum: 6,
      },
    }).state;
    withAid(data);
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.6)
      .mockReturnValueOnce(0);
    const response = await execute();
    expect(response.status).toBe(200);
    expect((await response.json()).summary).toMatchObject({
      powerAttackPenalty: 2,
      attackTotal: 13,
    });
    expect(transaction.update.mock.calls[0][1]).toMatchObject({
      session: {
        participants: {
          "actor-participant": {
            temporaryModifiers: [],
            weakenedTraits: [
              expect.objectContaining({ points: 3, maximum: 6 }),
            ],
          },
        },
      },
    });
    expect(random).toHaveBeenCalledTimes(2);
  });

  it("rejects N beyond the bonus after two lost PP without rolling or writing", async () => {
    const { actor, data, transaction } = fixture();
    actor.attributes.find((attribute) => attribute.id === "DES")!.value = 2;
    data.session = applySessionEvent(data.session, {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "weak-DES",
        participantId: "actor-participant",
        traitId: "DES",
        points: 2,
        maximum: 6,
      },
    }).state;
    const before = structuredClone(data);
    const random = vi.spyOn(Math, "random").mockReturnValue(0.55);
    expect((await execute()).status).toBe(400);
    expect(random).not.toHaveBeenCalled();
    expect(transaction.update).not.toHaveBeenCalled();
    expect(data).toEqual(before);
  });

  it("loads the option cap and active posture from the authenticated sheet and encounter", async () => {
    const { actor } = fixture(2);
    actor.advantages = [{ id: "pa", advantageId: "ataque_poderoso", ranks: 1 }];
    const response = await GET(
      new Request("http://localhost/api/encounters/weaken-api/weaken", {
        headers: { Authorization: "Bearer test-token" },
      }),
      { params: Promise.resolve({ encounterId: "weaken-api" }) },
    );
    expect(response.status).toBe(200);
    expect((await response.json()).options).toMatchObject({
      actorId: "actor-participant",
      maxPowerAttackPenalty: 5,
      activePowerAttackPenalty: 2,
      attacks: [expect.objectContaining({ rank: 5, targetTrait: "forca" })],
    });
  });

  it("caches direct dice across transaction retries", async () => {
    const { transaction, database } = fixture();
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.55)
      .mockReturnValueOnce(0.35);
    const attempts: unknown[] = [];
    database.runTransaction.mockImplementation(async (callback) => {
      attempts.push(await callback(transaction));
      const result = await callback(transaction);
      attempts.push(result);
      return result;
    });
    const response = await execute();
    expect(response.status).toBe(200);
    const body = await response.json();
    for (const attempt of attempts)
      expect(attempt).toMatchObject({ summary: body.summary });
    expect(random).toHaveBeenCalledTimes(2);
    expect(transaction.update).toHaveBeenCalledTimes(2);
  });

  it("rejects malformed N before db access and cached dice allocation", async () => {
    fixture();
    const random = vi.spyOn(Math, "random").mockReturnValue(0.55);
    for (const value of [-1, 6, 1.5, "2", null])
      expect(
        (await execute({ ...payload, powerAttackPenalty: value })).status,
      ).toBe(400);
    expect(mocks.getAdminDb).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();
  });

  it.each([0, 1, 3])(
    "rejects a reset/conflict N=%s without rolling or writing",
    async (penalty) => {
      const { transaction } = fixture(2),
        random = vi.spyOn(Math, "random").mockReturnValue(0.55);
      expect(
        (await execute({ ...payload, powerAttackPenalty: penalty })).status,
      ).toBe(400);
      expect(random).not.toHaveBeenCalled();
      expect(transaction.update).not.toHaveBeenCalled();
    },
  );

  it("reuses an omitted N from the stored posture", async () => {
    fixture(2);
    vi.spyOn(Math, "random")
      .mockReturnValueOnce(0.55)
      .mockReturnValueOnce(0.35);
    const response = await execute(legacyPayload);
    expect(response.status).toBe(200);
    expect((await response.json()).summary).toMatchObject({
      powerAttackPenalty: 2,
      effectiveWeakenRank: 7,
      attackTotal: 14,
    });
  });

  it("rejects an unavailable server-derived cap before any roll/write", async () => {
    const { transaction } = fixture(),
      random = vi.spyOn(Math, "random").mockReturnValue(0.55);
    expect((await execute({ ...payload, powerAttackPenalty: 3 })).status).toBe(
      400,
    );
    expect(random).not.toHaveBeenCalled();
    expect(transaction.update).not.toHaveBeenCalled();
  });

  it("persists consumed Aid together with target weakening", async () => {
    const { data, transaction } = fixture();
    withAid(data);
    vi.spyOn(Math, "random")
      .mockReturnValueOnce(0.55)
      .mockReturnValueOnce(0.35);
    const response = await execute();
    expect(response.status).toBe(200);
    expect((await response.json()).summary.attackTotal).toBe(12 + 4 + 2 - 2);
    expect(transaction.update.mock.calls[0][1]).toMatchObject({
      session: {
        participants: {
          "actor-participant": { temporaryModifiers: [] },
          "target-participant": {
            weakenedTraits: [expect.objectContaining({ maximum: 7 })],
          },
        },
      },
    });
    expect(
      data.session.participants["actor-participant"].temporaryModifiers,
    ).toHaveLength(1);
  });

  it.each([undefined, 0, 2])(
    "persists consumed Aid on a miss with N=%s using only one die",
    async (penalty) => {
      const { data, transaction } = fixture();
      withAid(data);
      const random = vi.spyOn(Math, "random").mockReturnValueOnce(0);
      const response = await execute(
        penalty === undefined
          ? legacyPayload
          : { ...legacyPayload, powerAttackPenalty: penalty },
      );
      expect(response.status).toBe(200);
      expect((await response.json()).summary).toMatchObject({
        outcome: "miss",
        lostPoints: 0,
      });
      expect(transaction.update.mock.calls[0][1]).toMatchObject({
        session: {
          participants: {
            "actor-participant": { temporaryModifiers: [] },
          },
        },
      });
      expect(
        transaction.update.mock.calls[0][1].session.participants[
          "target-participant"
        ].weakenedTraits ?? [],
      ).toEqual([]);
      expect(random).toHaveBeenCalledTimes(1);
    },
  );

  it("rejects fabricated mechanics, unauthenticated and non-active users", async () => {
    const { transaction } = fixture();
    const random = vi.spyOn(Math, "random").mockReturnValue(0.55);
    for (const field of [
      "effectiveWeakenRank",
      "effectRank",
      "attackBonus",
      "lostPoints",
      "hasPowerAttack",
    ]) {
      expect((await execute({ ...payload, [field]: 99 })).status).toBe(400);
    }
    expect((await execute(payload, false)).status).toBe(401);
    expect(mocks.getAdminDb).not.toHaveBeenCalled();
    mocks.verifyIdToken.mockResolvedValue({ uid: "non-active-owner" });
    expect((await execute()).status).toBe(403);
    expect(transaction.update).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();
  });

  it.each(["multiattack", "split"])(
    "rejects server-derived mechanics in %s requests before DB access",
    async (mode) => {
      fixture();
      const random = vi.spyOn(Math, "random").mockReturnValue(0.55);
      const response = await execute({
        mode,
        powerId: "drain",
        effectId: "enfraquecer",
        targetIds: ["target-participant", "other-target"],
        ...(mode === "split" ? { targetRanks: [2, 3] } : {}),
        powerAttackPenalty: 2,
        effectiveWeakenRank: 7,
      });
      expect(response.status).toBe(400);
      expect(mocks.getAdminDb).not.toHaveBeenCalled();
      expect(random).not.toHaveBeenCalled();
    },
  );
});


it("requires a current table version for a versioned map attack before rolling or writing", async () => {
  const { transaction } = fixture();
  const random = vi.spyOn(Math, "random").mockReturnValue(0.55);
  for (const expectedVersion of [0, 1.5, "1", null]) {
    expect((await execute({ ...payload, expectedVersion })).status).toBe(400);
  }
  expect((await execute({ ...payload, expectedVersion: 2 })).status).toBe(409);
  expect(random).not.toHaveBeenCalled();
  expect(transaction.update).not.toHaveBeenCalled();
  const response = await execute({ ...payload, expectedVersion: 1 });
  expect(response.status, await response.clone().text()).toBe(200);
  expect((await response.json()).summary).toMatchObject({targetId: payload.targetId});
  expect(transaction.update).toHaveBeenCalledTimes(1);
});
