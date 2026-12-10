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

function afflictionPower(): Power {
  return {
    id: "stun",
    name: "Pulso Neural",
    rank: 5,
    descriptors: [],
    modifiers: [],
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

function fixture(activePenalty?: number, mounted = false) {
  const actor = sheet("actor-sheet", "actor-owner", [afflictionPower()]);
  const target = sheet("target-sheet", "target-owner");
  const vehicleProfile = {
    kind: "vehicle",
    size: "medium",
    defense: 0,
    toughness: 5,
    strength: 0,
    speed: [{ mode: "ground", effectId: "speed", rank: 1 }],
    mountedAfflictionRank: 4,
  } as const;
  const vehicle = {
    id: "car",
    kind: "equipment" as const,
    name: "Carro",
    pointCost: 5,
    profile: vehicleProfile,
  };
  if (mounted) {
    actor.assets = [vehicle];
    actor.advantages = [
      { id: "equipment", advantageId: "equipamento", ranks: 1 },
    ];
    actor.powers = [];
  }
  let state = createEncounterState("affliction-api");
  let session = createSessionState();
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
        ...(mounted
          ? { position: { x: id === "actor-participant" ? 0 : 5, y: 0 } }
          : {}),
        ...(mounted && id === "actor-participant"
          ? { vehicleAssetId: "car", vehicleLabel: "Carro", vehicleProfile }
          : {}),
      },
    }).state;
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId: id,
      kind: "character",
      ...(mounted && id === "actor-participant"
        ? { equipmentAssets: [vehicle] }
        : {}),
    }).state;
  }
  state = applyEncounterEvent(state, { type: "start-encounter" }).state;
  if (activePenalty !== undefined) {
    state.participants["actor-participant"].powerAttackManeuver = {
      penalty: activePenalty,
    };
  }
  const data = {
    adminId: "admin",
    title: "Aflição API",
    participantUserIds: [actor.userId, target.userId],
    state,
    session,
    status: "active",
    version: 1,
  };
  const snapshots = new Map<
    string,
    { id: string; exists: boolean; data: () => object }
  >();
  snapshots.set("encounters/affliction-api", {
    id: "affliction-api",
    exists: true,
    data: () => data,
  });
  for (const character of [actor, target]) {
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

const payload = {
  powerId: "stun",
  effectId: "aflicao",
  targetId: "target-participant",
  powerAttackPenalty: 2,
};
function execute(input: object = payload, authenticated = true) {
  return POST(
    new Request("http://localhost/api/encounters/affliction-api/affliction", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authenticated ? { Authorization: "Bearer test-token" } : {}),
      },
      body: JSON.stringify(input),
    }),
    { params: Promise.resolve({ encounterId: "affliction-api" }) },
  );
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


describe("authenticated direct Affliction Power Attack POST", () => {
  it("applies Power Attack to the direct Affliction attack and resistance", async () => {
    const { transaction } = fixture();
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.55)
      .mockReturnValueOnce(0.35);
    const response = await execute();
    expect(response.status).toBe(200);
    expect((await response.json()).summary).toMatchObject({
      powerAttackPenalty: 2,
      effectiveAfflictionRank: 7,
      attackTotal: 14,
      resistance: {
        total: 9,
        difficultyClass: 17,
        outcome: "failed",
        degree: -2,
      },
      appliedStage: 2,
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
    expect(random).toHaveBeenCalledTimes(2);
  });

  it("persists consumed server-owned Aid alongside the Affliction conditions", async () => {
    const { transaction, data } = fixture();
    data.session = applySessionEvent(data.session, {
      type: "apply-temporary-modifier",
      modifier: {
        id: "aid:actor-participant:target-participant:1",
        participantId: "actor-participant",
        label: "Auxílio",
        value: 2,
        appliesTo: ["ataque"],
        appliesToDescriptors: ["target-participant"],
        consumption: "next-applicable-check",
        source: "aid",
      },
    }).state;
    vi.spyOn(Math, "random")
      .mockReturnValueOnce(0.55)
      .mockReturnValueOnce(0.35);
    const response = await execute();
    expect(response.status).toBe(200);
    expect((await response.json()).summary.attackTotal).toBe(12 + 4 + 2 - 2);
    expect(transaction.update).toHaveBeenCalledTimes(1);
    expect(transaction.update.mock.calls[0][1]).toMatchObject({
      session: {
        participants: {
          "actor-participant": { temporaryModifiers: [] },
          "target-participant": {
            conditions: [
              expect.objectContaining({
                conditionId: "atordoado",
                stage: 2,
              }),
            ],
          },
        },
      },
    });
  });

  it("reuses cached dice and posture when the transaction callback retries", async () => {
    const { transaction, database } = fixture();
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.55)
      .mockReturnValueOnce(0.35);
    const attempts: unknown[] = [];
    database.runTransaction.mockImplementation(
      async (callback: (tx: typeof transaction) => Promise<unknown>) => {
        attempts.push(await callback(transaction));
        const result = await callback(transaction);
        attempts.push(result);
        return result;
      },
    );
    const response = await execute();
    expect(response.status).toBe(200);
    const body = await response.json();
    for (const attempt of attempts)
      expect(attempt).toMatchObject({ summary: body.summary });
    expect(transaction.update).toHaveBeenCalledTimes(2);
    expect(random).toHaveBeenCalledTimes(2);
  });

  it("rejects malformed selections before database access and rejects posture reset before rolls", async () => {
    fixture();
    const random = vi.spyOn(Math, "random").mockReturnValue(0.55);
    for (const penalty of [-1, 6, 1.5, "2", null]) {
      expect(
        (await execute({ ...payload, powerAttackPenalty: penalty })).status,
      ).toBe(400);
    }
    expect(mocks.getAdminDb).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();

    const { transaction } = fixture(2);
    expect((await execute({ ...payload, powerAttackPenalty: 0 })).status).toBe(
      400,
    );
    expect(transaction.update).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();
  });

  it("rejects client claims of effective rank and unauthenticated requests", async () => {
    const { transaction } = fixture();
    expect(
      (await execute({ ...payload, effectiveAfflictionRank: 99 })).status,
    ).toBe(400);
    expect((await execute(payload, false)).status).toBe(401);
    expect(mocks.getAdminDb).not.toHaveBeenCalled();
    expect(transaction.update).not.toHaveBeenCalled();
  });
});

it("persists a mounted Affliction for the authorized actor and rejects client-owned combat data", async () => {
  const { transaction, data } = fixture(undefined, true);
  const input = {
    powerId: "mounted-affliction:car",
    effectId: "aflicao",
    targetId: "target-participant",
    mountedVehicleAssetId: "car",
  };
  expect((await execute(input, false)).status).toBe(401);
  expect(
    (await execute({ ...input, rank: 99, resistance: "vontade" })).status,
  ).toBe(400);
  expect(
    (await execute({ ...input, mountedVehicleAssetId: "foreign" })).status,
  ).toBe(400);
  expect(transaction.update).not.toHaveBeenCalled();

  const response = await execute(input);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    summary: { mountedVehicleAssetId: "car", effectId: "aflicao" },
  });
  expect(transaction.update).toHaveBeenCalledTimes(1);
  expect(transaction.update.mock.calls[0][0]).toMatchObject({
    path: "encounters/affliction-api",
  });
  expect(transaction.update.mock.calls[0][1]).toMatchObject({
    version: 2,
    state: { initiativeOrder: data.state.initiativeOrder },
  });
});

it.each([
  ["complete", "none"],
  ["none", "unknown-location"],
] as const)("rejects mounted Affliction with GM visibility veto (%s / %s) before rolling or writing", async (cover, concealment) => {
  const { transaction, data } = fixture(undefined, true);
  data.state = applyEncounterEvent(data.state, {
    type: "set-direct-attack-visibility", attackerId: "actor-participant",
    targetId: "target-participant", cover, concealment, expectedVersion: 1,
  }).state;
  const die = vi.spyOn(Math, "random").mockReturnValue(0.9);
  const response = await execute({
    powerId: "mounted-affliction:car", effectId: "aflicao",
    targetId: "target-participant", mountedVehicleAssetId: "car",
  });
  expect(response.status).toBe(400);
  expect(await response.text()).toMatch(/não está disponível/);
  expect(die).not.toHaveBeenCalled();
  expect(transaction.update).not.toHaveBeenCalled();
});

describe("versioned attack tradeoffs on direct Affliction", () => {
  const choice = {
    powerId: payload.powerId, effectId: payload.effectId, targetId: payload.targetId,
    attackTradeoff: { maneuver: "accurate", amount: 2 },
  };
  it("requires a live version and rejects a forged adjustment without a write", async () => {
    const { transaction } = fixture();
    expect((await execute(choice)).status).toBe(400);
    expect((await execute({ ...choice, attackTradeoffVersion: 2 })).status).toBe(409);
    expect((await execute({ ...choice, attackTradeoff: { ...choice.attackTradeoff, effectRank: 40 }, attackTradeoffVersion: 1 })).status).toBe(400);
    expect(transaction.update).not.toHaveBeenCalled();
  });

  it("uses the requested tradeoff before the attack roll and stores it with the result", async () => {
    const { transaction } = fixture();
    vi.spyOn(Math, "random").mockReturnValueOnce(0.55).mockReturnValueOnce(0.35);
    const response = await execute({ ...choice, attackTradeoffVersion: 1 });
    expect(response.status).toBe(200);
    expect((await response.json()).summary).toMatchObject({
      attackTotal: 18, effectiveAfflictionRank: 3, resistance: { difficultyClass: 13 },
    });
    expect(transaction.update.mock.calls[0][1]).toMatchObject({
      session: { participants: { "actor-participant": { attackTradeoffStance: choice.attackTradeoff } } },
    });
  });
});

it("authoritatively applies medium range and cover before rolling a positioned Affliction", async () => {
  const { data, transaction } = fixture();
  for (const [participantId, x] of [["actor-participant", 0], ["target-participant", 150]] as const) {
    data.state = applyEncounterEvent(data.state, { type: "set-position", participantId, position: { x, y: 0 } }).state;
  }
  data.state = applyEncounterEvent(data.state, {
    type: "set-direct-attack-visibility", attackerId: "actor-participant", targetId: "target-participant",
    expectedVersion: 1, cover: "partial", concealment: "none",
  }).state;
  const die = vi.spyOn(Math, "random").mockReturnValueOnce(0.85).mockReturnValueOnce(0.8);
  const response = await execute({ powerId: payload.powerId, effectId: payload.effectId, targetId: payload.targetId });
  expect(response.status, await response.clone().text()).toBe(200);
  expect((await response.json()).summary).toMatchObject({ spatialAssessment: "verified", attackTotal: 18 });
  expect(die).toHaveBeenCalledTimes(2);
  expect(transaction.update).toHaveBeenCalledTimes(1);
});

it("does not draw or write when a positioned target is behind a private barrier", async () => {
  const { data, transaction } = fixture();
  for (const [participantId, x] of [["actor-participant", 0], ["target-participant", 30]] as const) {
    data.state = applyEncounterEvent(data.state, { type: "set-position", participantId, position: { x, y: 0 } }).state;
  }
  data.state = applyEncounterEvent(data.state, { type: "add-line-of-effect-blocker",
    blocker: { id: "private-map-wall", start: { x: 15, y: -1 }, end: { x: 15, y: 1 } },
  }).state;
  const die = vi.spyOn(Math, "random");
  const response = await execute({ powerId: payload.powerId, effectId: payload.effectId, targetId: payload.targetId });
  expect(response.status).toBe(400);
  const body = await response.text();
  expect(body).toMatch(/linha de efeito/);
  expect(body).not.toContain("private-map-wall");
  expect(die).not.toHaveBeenCalled();
  expect(transaction.update).not.toHaveBeenCalled();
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


it("rejects an obsolete area selection before a roll and rejects malformed geometry", async () => {
  const { transaction } = fixture();
  const random = vi.spyOn(Math, "random");
  const valid = {
    mode: "area-perception", powerId: payload.powerId, effectId: payload.effectId,
    geometry: { shape: "burst", origin: { x: 5, y: 0 } },
    perception: { sense: "vision", originPerceived: true, targetEvidence: [
      { targetId: "actor-participant", sense: "vision", targetPointPerceived: true },
    ] },
    expectedVersion: 2,
  };
  expect((await execute({ ...valid, geometry: { shape: "burst", origin: { x: 0.6, y: 0 } } })).status).toBe(400);
  expect((await execute({ ...valid, expectedVersion: "2" })).status).toBe(400);
  expect((await execute({ ...valid, radiusFeet: 100 })).status).toBe(400);
  expect((await execute(valid)).status).toBe(409);
  expect(random).not.toHaveBeenCalled();
  expect(transaction.update).not.toHaveBeenCalled();
});
