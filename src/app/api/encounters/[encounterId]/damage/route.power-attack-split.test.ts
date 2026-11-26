import { resolveEncounterExtraAction } from "@/modules/encounter-session-state/application/resolve-encounter-extra-action";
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

function fixture(activePenalty?: number, direct = false) {
  const power: Power = {
    id: "split-blast",
    name: "Rajada dividida",
    rank: 5,
    descriptors: [],
    modifiers: direct
      ? []
      : [
          {
            id: "split-1",
            modifierId: "dividido",
            modifier: {
              id: "dividido",
              name: "Dividido",
              type: "extra",
              costPerRank: 1,
              isFlat: true,
              description: "",
            },
          },
        ],
    effects: [
      {
        id: "dano",
        name: "Dano",
        baseCost: 1,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "distancia",
        duration: "instantaneo",
      },
    ],
  };
  const actor = sheet("actor-sheet", "actor-owner", [power]);
  const first = sheet("first-sheet", "first-owner");
  const second = sheet("second-sheet", "second-owner");
  let state = createEncounterState("split-api");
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
  if (activePenalty !== undefined)
    state.participants["actor-participant"].powerAttackManeuver = {
      penalty: activePenalty,
    };
  const data = {
    adminId: "admin",
    title: "Split",
    participantUserIds: [actor.userId, first.userId, second.userId],
    state,
    session,
    status: "active",
    version: 1,
  };
  const snapshots = new Map<
    string,
    { id: string; exists: boolean; data: () => object }
  >();
  snapshots.set("encounters/split-api", {
    id: "split-api",
    exists: true,
    data: () => data,
  });
  for (const character of [actor, first, second])
    snapshots.set(`users/${character.userId}/characters/${character.id}`, {
      id: character.id,
      exists: true,
      data: () => character,
    });
  const transaction = {
    get: vi.fn(
      async (ref: Reference) =>
        snapshots.get(ref.path) ?? {
          id: ref.id,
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
  return { data, transaction, database, actor, first };
}

const payload = {
  powerId: "split-blast",
  effectId: "dano",
  mode: "split",
  targetIds: ["first-participant", "second-participant"],
  targetRanks: [3, 4],
  powerAttackPenalty: 2,
};
function execute(input: object = payload, authenticated = true) {
  return POST(
    new Request("http://localhost/api/encounters/split-api/damage", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authenticated ? { Authorization: "Bearer test-token" } : {}),
      },
      body: JSON.stringify(input),
    }),
    { params: Promise.resolve({ encounterId: "split-api" }) },
  );
}

beforeEach(() => {
  mocks.verifyIdToken.mockReset();
  mocks.getAdminDb.mockReset();
  mocks.mapFirestoreToCharacter.mockReset();
});
afterEach(() => vi.restoreAllMocks());

describe("authenticated Split Power Attack POST runtime", () => {
  it("executes the real domain and transaction with the effective allocation", async () => {
    const { transaction } = fixture();
    const random = vi.spyOn(Math, "random").mockReturnValue(0.9);
    const response = await execute();
    expect(response.status).toBe(200);
    expect((await response.json()).summary).toMatchObject({
      mode: "split",
      powerAttackPenalty: 2,
      effectiveDamageRank: 7,
      targetRanks: [3, 4],
      attacks: [
        { attackTotal: 21, rank: 3 },
        { attackTotal: 21, rank: 4 },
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
    });
    expect(random).toHaveBeenCalledTimes(3);
  });

  it("rejects an unavailable tradeoff before rolls and writes", async () => {
    const { transaction, data } = fixture();
    const before = structuredClone(data);
    const random = vi.spyOn(Math, "random").mockReturnValue(0.9);
    const response = await execute({
      ...payload,
      powerAttackPenalty: 3,
      targetRanks: [4, 4],
    });
    expect(response.status).toBe(400);
    expect((await response.json()).message).toMatch(/Power Attack/);
    expect(transaction.update).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();
    expect(data).toEqual(before);
  });

  it("reuses omitted active posture and rejects an attempted reset", async () => {
    const { transaction } = fixture(2);
    const random = vi.spyOn(Math, "random").mockReturnValue(0.9);
    const input = {
      powerId: payload.powerId,
      effectId: payload.effectId,
      mode: "split",
      targetIds: payload.targetIds,
      targetRanks: payload.targetRanks,
    };
    const response = await execute(input);
    expect(response.status).toBe(200);
    expect((await response.json()).summary).toMatchObject({
      powerAttackPenalty: 2,
      effectiveDamageRank: 7,
    });
    transaction.update.mockClear();
    random.mockClear();
    const conflicting = await execute({ ...input, powerAttackPenalty: 0 });
    expect(conflicting.status).toBe(400);
    expect(transaction.update).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();
  });

  it("reuses the same lazy dice when the transaction callback retries", async () => {
    const { transaction, database } = fixture();
    const random = vi.spyOn(Math, "random").mockReturnValue(0.9);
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
    expect(transaction.update).toHaveBeenCalledTimes(2);
    expect(random).toHaveBeenCalledTimes(3);
  });

  it("preserves omitted and zero penalty requests without a posture", async () => {
    fixture();
    vi.spyOn(Math, "random").mockReturnValue(0.9);
    const input = {
      powerId: payload.powerId,
      effectId: payload.effectId,
      mode: "split",
      targetIds: payload.targetIds,
      targetRanks: [2, 3],
    };
    for (const request of [input, { ...input, powerAttackPenalty: 0 }]) {
      const response = await execute(request);
      expect(response.status).toBe(200);
      expect((await response.json()).summary).toMatchObject({
        powerAttackPenalty: 0,
        effectiveDamageRank: 5,
        targetRanks: [2, 3],
      });
    }
  });

  it.each([-1, 6, 1.5, "2", null])(
    "rejects malformed penalty %s before database access",
    async (penalty) => {
      fixture();
      const random = vi.spyOn(Math, "random").mockReturnValue(0.9);
      const response = await execute({
        ...payload,
        powerAttackPenalty: penalty,
      });
      expect(response.status).toBe(400);
      expect(mocks.getAdminDb).not.toHaveBeenCalled();
      expect(random).not.toHaveBeenCalled();
    },
  );

  it("rejects client claims of effective rank and unauthenticated requests", async () => {
    const { transaction } = fixture();
    expect(
      (await execute({ ...payload, effectiveDamageRank: 99 })).status,
    ).toBe(400);
    expect((await execute(payload, false)).status).toBe(401);
    expect(mocks.getAdminDb).not.toHaveBeenCalled();
    expect(transaction.update).not.toHaveBeenCalled();
  });
});

describe("authenticated direct Damage range POST runtime", () => {
  const input = {
    powerId: payload.powerId,
    effectId: "dano",
    targetId: "first-participant",
  };

  it.each([
    [undefined, /Posicione o alvo/],
    [{ x: 100, y: 0, z: 1 }, /Posicione o alvo/],
    [{ x: 501, y: 0 }, /fora de alcance/],
  ] as const)(
    "rejects stored target %j without RNG or writes",
    async (position, expected) => {
      const { data, transaction } = fixture(undefined, true);
      data.state.participants["actor-participant"].position = { x: 0, y: 0 };
      data.state.participants["first-participant"].position = position;
      const unchanged = structuredClone(data);
      const random = vi.spyOn(Math, "random");
      const response = await execute(input);
      expect(response.status).toBe(400);
      expect((await response.json()).message).toMatch(expected);
      expect(random).not.toHaveBeenCalled();
      expect(transaction.update).not.toHaveBeenCalled();
      expect(data).toEqual(unchanged);
    },
  );

  it("accepts the long-range boundary and keeps the same dice on retry", async () => {
    const { data, transaction, database } = fixture(undefined, true);
    data.state.participants["actor-participant"].position = { x: 0, y: 0 };
    data.state.participants["first-participant"].position = { x: 500, y: 0 };
    const random = vi.spyOn(Math, "random").mockReturnValue(0.9);
    const attempts: unknown[] = [];
    database.runTransaction.mockImplementation(async (callback) => {
      attempts.push(await callback(transaction));
      const second = await callback(transaction);
      attempts.push(second);
      return second;
    });
    const response = await execute(input);
    expect(response.status).toBe(200);
    const { summary } = await response.json();
    expect(summary).toMatchObject({
      outcome: "hit",
      attackTotal: 18,
      resistance: { difficultyClass: 20 },
    });
    expect(attempts).toHaveLength(2);
    for (const attempt of attempts) expect(attempt).toMatchObject({ summary });
    expect(random).toHaveBeenCalledTimes(2);
    expect(transaction.update).toHaveBeenCalledTimes(2);
    expect(transaction.update.mock.calls[1][1]).toMatchObject({
      version: 2,
      state: { actionsByParticipant: { "actor-participant": { standard: 0 } } },
    });
  });

  it("does not accept client-supplied positions", async () => {
    fixture(undefined, true);
    const random = vi.spyOn(Math, "random");
    const response = await execute({
      ...input,
      targetPosition: { x: 0, y: 0 },
    });
    expect(response.status).toBe(400);
    expect(mocks.getAdminDb).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();
  });
});

describe("authenticated Direct Damage Extra Effort Bonus POST", () => {
  const directBonus = {
    powerId: payload.powerId,
    effectId: "dano",
    targetId: "first-participant",
    extraEffortBonusVersion: 1,
  };

  it("commits check and cost atomically and rejects replay without rolling", async () => {
    const { data, transaction } = fixture(undefined, true);
    data.state.participants["actor-participant"].position = { x: 0, y: 0 };
    data.state.participants["first-participant"].position = { x: 20, y: 0 };
    transaction.update.mockImplementation(() => {
      const patch = transaction.update.mock.lastCall?.[1];
      Object.assign(data, patch);
    });
    const random = vi.spyOn(Math, "random").mockReturnValue(0.3);
    const first = await execute(directBonus);
    expect(first.status).toBe(200);
    expect((await first.json()).summary).toMatchObject({
      outcome: "hit",
      attackTotal: 13,
      extraEffortBonus: 2,
    });
    const spent = data.session.participants["actor-participant"].extraEffort;
    expect(spent).toEqual({
      usedTurnKey: String(data.state.round) + ":actor-participant",
      pendingFatigue: 1,
    });
    expect(data.version).toBe(2);

    random.mockClear();
    expect((await execute(directBonus)).status).toBe(409);
    expect(
      (await execute({ ...directBonus, extraEffortBonusVersion: 2 })).status,
    ).toBe(400);
    expect(random).not.toHaveBeenCalled();
    expect(transaction.update).toHaveBeenCalledTimes(1);
  });

  it("keeps Charge and Bonus separate and blocks Bonus after the existing Extra Action", async () => {
    const { data, transaction } = fixture(undefined, true);
    data.state.participants["actor-participant"].position = { x: 0, y: 0 };
    data.state.participants["first-participant"].position = { x: 20, y: 0 };
    const random = vi.spyOn(Math, "random").mockReturnValue(0.3);

    const mixed = await execute({ ...directBonus, chargeDestination: { x: 15, y: 0 } });
    expect(mixed.status).toBe(400);
    expect(transaction.update).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();

    const resolved = resolveEncounterExtraAction(
      data.state, data.session, "actor-participant", data.state.round,
    );
    data.state = resolved.encounter;
    data.session = resolved.session;
    expect((await execute(directBonus)).status).toBe(400);
    expect(transaction.update).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();
    expect(data.session.participants["actor-participant"].extraEffort.pendingFatigue).toBe(1);
  });

  it("does not accept another owner's turn, fabricated bonus or another mode", async () => {
    const { transaction } = fixture(undefined, true);
    mocks.verifyIdToken.mockResolvedValue({ uid: "first-owner" });
    const random = vi.spyOn(Math, "random").mockReturnValue(0.9);
    expect((await execute(directBonus)).status).not.toBe(200);
    expect(
      (await execute({ ...directBonus, extraEffortBonusVersion: 1.5 })).status,
    ).toBe(400);
    expect(
      (await execute({ ...payload, extraEffortBonusVersion: 1 })).status,
    ).toBe(400);
    expect(transaction.update).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();
  });
});

describe("authenticated Area Damage Evasion POST runtime", () => {
  it("persists the different outcomes from a target's saved Evasion rank", async () => {
    const { data, transaction, actor, first } = fixture(undefined, true);
    const power = actor.powers[0];
    power.effects[0].range = "perto";
    power.modifiers = [
      {
        id: "area-1",
        modifierId: "area",
        modifier: {
          id: "area",
          name: "Área",
          type: "extra",
          costPerRank: 1,
          description: "",
        },
      },
    ];
    first.advantages = [
      { id: "evasion", advantageId: "esquiva_aprimorada", ranks: 2 },
    ];
    data.state.participants["actor-participant"].position = { x: 0, y: 0 };
    data.state.participants["first-participant"].position = { x: 3, y: 4 };
    data.state.participants["second-participant"].position = { x: 10, y: 0 };
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.45)
      .mockReturnValueOnce(0.72)
      .mockReturnValueOnce(0.45)
      .mockReturnValueOnce(0.72);
    const response = await execute({
      powerId: power.id,
      effectId: "dano",
      mode: "area-burst",
    });
    expect(response.status).toBe(200);
    const { summary, encounter } = await response.json();
    expect(summary.mode).toBe("area-burst");
    const results = new Map(
      summary.targets.map((target: { targetId: string }) => [
        target.targetId,
        target,
      ]),
    );
    expect(results.get("first-participant")).toMatchObject({
      dodge: { total: 18, outcome: "dodged", difficultyClass: 15 },
      resistance: { total: 17, difficultyClass: 17, outcome: "resisted" },
      target: { damageResistancePenalty: 0 },
    });
    expect(results.get("second-participant")).toMatchObject({
      dodge: { total: 13, outcome: "failed", difficultyClass: 15 },
      resistance: { total: 17, difficultyClass: 20, outcome: "failed" },
      target: { damageResistancePenalty: -1 },
    });
    expect(random).toHaveBeenCalledTimes(4);
    expect(transaction.update).toHaveBeenCalledOnce();
    expect(transaction.update.mock.calls[0][1]).toMatchObject({
      version: 2,
      state: { actionsByParticipant: { "actor-participant": { standard: 0 } } },
      session: {
        participants: {
          "first-participant": { temporaryModifiers: [] },
          "second-participant": {
            temporaryModifiers: [expect.objectContaining({ value: -1 })],
          },
        },
      },
    });
    expect(encounter.session).toEqual(
      transaction.update.mock.calls[0][1].session,
    );
  });
});
