import { POST as eventsPOST } from "../events/route";
import { POST as demoralizePOST } from "../demoralize/route";
import { POST as dynamicArraysPOST } from "../dynamic-arrays/route";
import { POST as devicesPOST } from "../devices/route";
import { POST as afflictionPOST } from "../affliction/route";
import { POST as recoverDamagePOST } from "../recover-damage/route";
import { listInterposeCandidates } from "@/modules/encounter-session-state/application/interpose-damage";
import { getDirectAttackVisibilityModifiers } from "@/modules/encounter-session-state/application/direct-attack-visibility";
import { POST as interposePOST } from "../interpose/route";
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

function grantSecondInterpose() {
  mocks.mapFirestoreToCharacter.mockImplementation(
    (_id: string, stored: CharacterDocument) =>
      stored.id === "second-sheet"
        ? {
            ...stored,
            defenses: { ...stored.defenses!, esquiva: 17 },
            advantages: [
              { id: "hero-interpose", advantageId: "interpor", ranks: 1 },
            ],
          }
        : stored,
  );
}

function interposeCommand(command: object) {
  return interposePOST(
    new Request("http://localhost/api/encounters/split-api/interpose", {
      method: "POST",
      headers: {
        Authorization: "Bearer test",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
    }),
    { params: Promise.resolve({ encounterId: "split-api" }) },
  );
}

describe("Direct Damage routine against minions", () => {
  it("binds the option to the current table version, rejects forged targets and skips only the attack die", async () => {
    const { data, transaction } = fixture(undefined, true);
    data.state = applyEncounterEvent(data.state, {
      type: "set-position", participantId: "actor-participant", position: { x: 0, y: 0 },
    }).state;
    data.state = applyEncounterEvent(data.state, {
      type: "set-position", participantId: "first-participant", position: { x: 15, y: 0 },
    }).state;
    const roll = vi.spyOn(Math, "random").mockReturnValue(0);
    const attack = { powerId: "split-blast", effectId: "dano", targetId: "first-participant", minionRoutineVersion: 1 };
    expect((await execute(attack)).status).toBe(400);
    expect((await execute({ ...attack, minionRoutineVersion: 2 })).status).toBe(409);
    expect(transaction.update).not.toHaveBeenCalled();
    expect(roll).not.toHaveBeenCalled();
    data.state = { ...data.state, minionParticipantIds: ["first-participant"] };
    const response = await execute(attack);
    const body = await response.json();
    expect(response.status, body.message).toBe(200);
    expect(body.summary).toMatchObject({ minionRoutine: true, outcome: "hit", attackTotal: 14, criticalHit: false });
    expect(roll).toHaveBeenCalledTimes(1);
    expect(transaction.update).toHaveBeenCalledTimes(1);
  });
});

describe("Direct Damage Interpose transaction", () => {
  it("reopens a saved hit without reroll, then one concurrent authorized reaction takes the hit", async () => {
    const { data, transaction, database } = fixture(undefined, true);
    // Use the same mutable store as the Firestore test fixture and serialize its held state.
    Object.assign(data, { createdAt: new Date(0), updatedAt: new Date(0) });
    data.state.participants["actor-participant"].position = { x: 0, y: 0 };
    data.state.participants["first-participant"].position = { x: 10, y: 0 };
    data.state.participants["second-participant"].position = { x: 5, y: 3 };
    const covered = {
      type: "set-direct-attack-visibility", attackerId: "actor-participant",
      targetId: "second-participant", cover: "complete", concealment: "none",
      expectedVersion: 1,
    } as const;
    const unrelated = { ...covered, attackerId: "first-participant", targetId: "actor-participant" };
    data.state = applyEncounterEvent(applyEncounterEvent(data.state, covered).state, unrelated).state;
    expect(() => getDirectAttackVisibilityModifiers(data.state, covered.attackerId, covered.targetId, "ranged", [])).toThrow(/não está disponível/);
    grantSecondInterpose();
    transaction.update.mockImplementation((_, patch) =>
      Object.assign(data, structuredClone(patch)),
    );
    let tail = Promise.resolve<unknown>(undefined);
    database.runTransaction.mockImplementation((callback) => {
      const result = tail.then(() => callback(transaction));
      tail = result.catch(() => undefined);
      return result;
    });
    const configure = {
      command: "configure",
      version: 1,
      interposerId: "second-participant",
      allyId: "first-participant",
      movementFeet: 30,
    };
    expect((await interposeCommand(configure)).status).toBe(403);
    mocks.verifyIdToken.mockResolvedValue({ uid: "admin", admin: true });
    expect((await interposeCommand(configure)).status).toBe(200);
    expect(data.version).toBe(2);

    mocks.verifyIdToken.mockResolvedValue({ uid: "actor-owner" });
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.9)
      .mockReturnValueOnce(0.72);
    const attack = await execute({
      powerId: payload.powerId,
      effectId: payload.effectId,
      targetId: "first-participant",
    });
    expect(attack.status).toBe(200);
    const hit = (await attack.json()).summary;
    expect(hit).toMatchObject({
      outcome: "hit",
      attackTotal: 23,
      interposeWindowId: "3",
    });
    expect(hit).not.toHaveProperty("resistance");
    expect(random).toHaveBeenCalledTimes(1);
    expect(data.state.actionsByParticipant["actor-participant"].standard).toBe(
      0,
    );
    expect(
      data.session.participants["first-participant"].temporaryModifiers,
    ).toEqual([]);
    data.state = JSON.parse(JSON.stringify(data.state));
    const pendingSnapshot = structuredClone(data);
    transaction.update.mockClear();
    const specializedCommand = (
      route: (
        request: Request,
        context: { params: Promise<{ encounterId: string }> },
      ) => Promise<Response>,
      path: string,
      body: object,
    ) =>
      route(
        new Request("http://localhost/api/encounters/split-api/" + path, {
          method: "POST",
          headers: {
            Authorization: "Bearer test",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
        }),
        { params: Promise.resolve({ encounterId: "split-api" }) },
      );
    mocks.verifyIdToken.mockResolvedValue({ uid: "admin", admin: true });
    const recovery = await specializedCommand(recoverDamagePOST, "recover-damage", {
      targetId: "first-participant",
      idempotencyKey: "held-hit",
    });
    expect(recovery.status).toBe(409);
    expect((await recovery.json()).message).toMatch(/Interposição pendente/);
    const device = await specializedCommand(devicesPOST, "devices", {
      participantId: "first-participant",
      assetId: "device",
      operation: "off-action-loss",
      expectedVersion: 3,
    });
    expect(device.status).toBe(409);
    expect((await device.json()).message).toMatch(/Interposição pendente/);
    const demoralize = await specializedCommand(demoralizePOST, "demoralize", {
      expectedVersion: 3,
      actorId: "actor-participant",
      targetId: "first-participant",
      method: "intimidation",
      interaction: "understands",
      leverage: 0,
    });
    expect(demoralize.status).toBe(409);
    expect((await demoralize.json()).message).toMatch(/Interposição pendente/);
    const teleport = await specializedCommand(eventsPOST, "events", {
      event: {
        type: "teleport",
        participantId: "actor-participant",
        position: { x: 4, y: 4 },
        expectedVersion: 3,
        gmConfirmedTeleportDestination: true,
      },
    });
    expect(teleport.status).toBe(409);
    expect((await teleport.json()).message).toMatch(/Interposição pendente/);
    mocks.verifyIdToken.mockResolvedValue({ uid: "actor-owner" });
    const maintain = await specializedCommand(eventsPOST, "events", {
      event: {
        type: "manage-affliction-concentration",
        participantId: "actor-participant",
        concentrationId: "active-concentration",
        turnKey: String(data.state.round) + ":actor-participant",
        mode: "maintain",
      },
    });
    expect(maintain.status).toBe(409);
    expect((await maintain.json()).message).toMatch(/Interposição pendente/);
    const resistance = await specializedCommand(eventsPOST, "events", {
      event: {
        type: "extra-effort-affliction-resistance",
        participantId: "actor-participant",
        scheduleId: "ordinary-affliction",
        expectedVersion: 3,
      },
    });
    expect(resistance.status).toBe(409);
    expect((await resistance.json()).message).toMatch(/Interposição pendente/);
    const allocation = await specializedCommand(
      dynamicArraysPOST,
      "dynamic-arrays",
      {
        arrayId: "array",
        encounterVersion: 3,
        entries: [{ powerId: "ray", effectId: "dano", rank: 3 }],
      },
    );
    expect(allocation.status).toBe(409);
    expect((await allocation.json()).message).toMatch(/Interposição pendente/);
    const affliction = await specializedCommand(afflictionPOST, "affliction", {
      powerId: "affliction-power",
      effectId: "aflicao",
      targetId: "first-participant",
    });
    expect(affliction.status).toBe(409);
    expect((await affliction.json()).message).toMatch(/Interposição pendente/);
    expect(transaction.update).not.toHaveBeenCalled();
    expect(data).toEqual(pendingSnapshot);
    expect(random).toHaveBeenCalledTimes(1);
    const claim = {
      command: "claim",
      version: 3,
      windowId: "3",
      interposerId: "second-participant",
    };
    mocks.verifyIdToken.mockResolvedValue({ uid: "first-owner" });
    expect((await interposeCommand(claim)).status).toBe(403);
    mocks.verifyIdToken.mockResolvedValue({ uid: "second-owner" });
    transaction.update.mockClear();
    const results = await Promise.all([
      interposeCommand(claim),
      interposeCommand(claim),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
    expect(transaction.update).toHaveBeenCalledTimes(1);
    expect(random).toHaveBeenCalledTimes(2);
    expect(data.state.interposeWindow).toBeUndefined();
    expect(data.state.interposeUsedRound?.["second-participant"]).toBe(
      data.state.round,
    );
    expect(data.state.participants["second-participant"].position).toEqual({
      x: 5,
      y: 0,
    });
    expect(data.state.directAttackVisibility).toEqual([
      expect.objectContaining({ attackerId: unrelated.attackerId, targetId: unrelated.targetId }),
    ]);
    expect(data.state.actionsByParticipant["actor-participant"].standard).toBe(
      0,
    );
    expect(
      data.session.participants["first-participant"].temporaryModifiers,
    ).toEqual([]);
    expect(
      data.session.participants["second-participant"].temporaryModifiers,
    ).toEqual(expect.arrayContaining([expect.objectContaining({ value: -1 })]));
    expect(
      listInterposeCandidates(
        data.state,
        data.session,
        "actor-participant",
        "first-participant",
      ),
    ).toEqual([]);
    expect(
      listInterposeCandidates(
        { ...data.state, round: data.state.round + 1 },
        data.session,
        "actor-participant",
        "first-participant",
      ),
    ).toEqual(["second-participant"]);
    // Neither a stale retry nor an attempt to reopen a completed hit spends dice or state.
    expect((await interposeCommand({ ...claim, version: 4 })).status).toBe(400);
    expect(random).toHaveBeenCalledTimes(2);
    expect(transaction.update).toHaveBeenCalledTimes(1);
    mocks.verifyIdToken.mockResolvedValue({ uid: "admin", admin: true });
    const returned = await eventsPOST(new Request("http://localhost/api/encounters/split-api/events", {
      method: "POST",
      headers: { Authorization: "Bearer test", "Content-Type": "application/json" },
      body: JSON.stringify({ event: {
        type: "set-position", participantId: covered.targetId, position: { x: 5, y: 3 },
      } }),
    }), { params: Promise.resolve({ encounterId: "split-api" }) });
    expect(returned.status, await returned.text()).toBe(200);
    expect(data.state.participants[covered.targetId].position).toEqual({ x: 5, y: 3 });
    expect(getDirectAttackVisibilityModifiers(data.state, covered.attackerId, covered.targetId, "ranged", [])).toEqual([]);
    expect(data.state.directAttackVisibility).toHaveLength(1);
  });

  it("preserves the immediate attack and resistance path with no GM-confirmed ally in reach", async () => {
    const { data, transaction } = fixture(undefined, true);
    data.state.participants["actor-participant"].position = { x: 0, y: 0 };
    data.state.participants["first-participant"].position = { x: 10, y: 0 };
    data.state.participants["second-participant"].position = { x: 100, y: 0 };
    data.state.interposeAllies = [
      {
        interposerId: "second-participant",
        allyId: "first-participant",
        movementFeet: 30,
      },
    ];
    grantSecondInterpose();
    const random = vi.spyOn(Math, "random").mockReturnValue(0.9);
    const response = await execute({
      powerId: payload.powerId,
      effectId: payload.effectId,
      targetId: "first-participant",
    });
    expect(response.status).toBe(200);
    expect((await response.json()).summary).toHaveProperty("resistance");
    expect(
      transaction.update.mock.calls[0][1].state.interposeWindow,
    ).toBeUndefined();
    expect(random).toHaveBeenCalledTimes(2);
  });
  it("rolls distinct Toughness and Fortitude dice across a retried Interpose finish", async () => {
    const { data, transaction, database } = fixture(undefined, true);
    Object.assign(data, { createdAt: new Date(0), updatedAt: new Date(0) });
    data.state.participants["actor-participant"].position = { x: 0, y: 0 };
    data.state.participants["first-participant"].position = { x: 10, y: 0 };
    data.state.participants["second-participant"].position = { x: 5, y: 3 };
    data.state.interposeAllies = [{
      interposerId: "second-participant", allyId: "first-participant", movementFeet: 30,
    }];
    grantSecondInterpose();
    transaction.update.mockImplementation((_, patch) => Object.assign(data, structuredClone(patch)));
    const random = vi.spyOn(Math, "random").mockReturnValueOnce(0.99);
    const open = await execute({ powerId: payload.powerId, effectId: payload.effectId, targetId: "first-participant" });
    expect(open.status, await open.text()).toBe(200);
    const recipient = "first-participant";
    data.session = applySessionEvent(data.session, {
      type: "apply-condition",
      condition: {
        id: "independent-incapacity", source: "extra-effort-fatigue", participantId: recipient,
        conditionId: "incapacitado", label: "Incapacitado", components: ["condition"],
      },
    }).state;
    const abandoned: (typeof data)[] = [];
    database.runTransaction.mockImplementation(async (callback) => {
      await callback({ ...transaction, update: vi.fn((_, patch) => { abandoned.push(patch); }) });
      return callback(transaction);
    });
    transaction.update.mockClear();
    random.mockClear().mockReturnValueOnce(0).mockReturnValueOnce(0.99).mockReturnValue(0);
    mocks.verifyIdToken.mockResolvedValue({ uid: "admin", admin: true });
    const result = await interposeCommand({
      command: "finish", version: 2, windowId: "2",
    });
    expect(result.status, await result.text()).toBe(200);
    expect(random).toHaveBeenCalledTimes(2);
    expect(abandoned[0].session).toEqual(data.session);
    expect(abandoned[0].state).toEqual(data.state);
    expect(transaction.update).toHaveBeenCalledTimes(1);
    expect(data.version).toBe(3);
    expect(data.state.interposeWindow).toBeUndefined();
    expect(data.session.participants[recipient].conditions).not.toContainEqual(expect.objectContaining({ conditionId: "morto" }));
    expect(data.session.participants[recipient].conditions).not.toContainEqual(expect.objectContaining({ conditionId: "moribundo" }));
    expect(data.session.participants[recipient].conditions).toContainEqual(expect.objectContaining({ id: "independent-incapacity" }));
  });

  it("lets only the GM finish an unclaimed hit on the original target", async () => {
    const { data, transaction } = fixture(undefined, true);
    Object.assign(data, { createdAt: new Date(0), updatedAt: new Date(0) });
    data.state.participants["actor-participant"].position = { x: 0, y: 0 };
    data.state.participants["first-participant"].position = { x: 10, y: 0 };
    data.state.participants["second-participant"].position = { x: 5, y: 3 };
    data.state.interposeAllies = [
      {
        interposerId: "second-participant",
        allyId: "first-participant",
        movementFeet: 30,
      },
    ];
    grantSecondInterpose();
    transaction.update.mockImplementation((_, patch) =>
      Object.assign(data, structuredClone(patch)),
    );
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.9)
      .mockReturnValueOnce(0.72);
    const opened = await execute({
      powerId: payload.powerId,
      effectId: payload.effectId,
      targetId: "first-participant",
    });
    expect(opened.status).toBe(200);
    const finish = { command: "finish", version: 2, windowId: "2" };
    expect((await interposeCommand(finish)).status).toBe(403);
    expect(random).toHaveBeenCalledTimes(1);
    mocks.verifyIdToken.mockResolvedValue({ uid: "admin", admin: true });
    expect((await interposeCommand(finish)).status).toBe(200);
    expect(data.state.interposeWindow).toBeUndefined();
    expect(data.state.interposeUsedRound).toBeUndefined();
    expect(data.state.participants["second-participant"].position).toEqual({
      x: 5,
      y: 3,
    });
    expect(
      data.session.participants["first-participant"].temporaryModifiers,
    ).toEqual(expect.arrayContaining([expect.objectContaining({ value: -1 })]));
    expect(
      data.session.participants["second-participant"].temporaryModifiers,
    ).toEqual([]);
    expect(random).toHaveBeenCalledTimes(2);
  });
});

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

it("blocks Split Power Attack after a direct Defensive Attack, before any second roll or write", async () => {
  const { data, transaction, actor } = fixture();
  Object.assign(data, { createdAt: new Date(0), updatedAt: new Date(0) });
  const direct = { ...actor.powers[0], id: "direct-blast", modifiers: [] };
  actor.powers.push(direct);
  data.state.participants["actor-participant"].position = { x: 0, y: 0 };
  data.state.participants["first-participant"].position = { x: 10, y: 0 };
  transaction.update.mockImplementation((_, patch) => Object.assign(data, structuredClone(patch)));
  const submitEvent = (event: object) => eventsPOST(new Request(
    "http://localhost/api/encounters/split-api/events", {
      method: "POST",
      headers: { Authorization: "Bearer test", "Content-Type": "application/json" },
      body: JSON.stringify({ event }),
    }), { params: Promise.resolve({ encounterId: "split-api" }) });
  const roll = vi.spyOn(Math, "random").mockReturnValue(0.75);

  const directResult = await execute({
    powerId: direct.id, effectId: "dano", targetId: "first-participant",
    attackTradeoff: { maneuver: "defensive", amount: 2 },
    attackTradeoffVersion: data.version,
  });
  expect(directResult.status, await directResult.text()).toBe(200);
  expect(data.session.participants["actor-participant"].attackTradeoffStance).toEqual({
    maneuver: "defensive", amount: 2,
  });
  expect((await submitEvent({
    type: "use-extra-effort-action", participantId: "actor-participant", round: 1,
  })).status).toBe(200);
  expect(data.state.actionsByParticipant["actor-participant"].standard).toBe(1);
  const before = structuredClone(data);
  const rollsBefore = roll.mock.calls.length;
  const writesBefore = transaction.update.mock.calls.length;

  const rejected = await execute();
  expect(rejected.status).toBe(400);
  expect(await rejected.json()).toMatchObject({ message: expect.stringContaining("manobra continua ativa") });
  expect(roll.mock.calls.length).toBe(rollsBefore);
  expect(transaction.update).toHaveBeenCalledTimes(writesBefore);
  expect(data).toEqual(before);

  mocks.verifyIdToken.mockResolvedValue({ uid: "admin", admin: true });
  for (let i = 0; i < 3; i++)
    expect((await submitEvent({ type: "advance-turn" })).status).toBe(200);
  expect(data.session.participants["actor-participant"].attackTradeoffStance).toBeUndefined();
  mocks.verifyIdToken.mockResolvedValue({ uid: "actor-owner" });
  const nextTurn = await execute();
  expect(nextTurn.status, await nextTurn.text()).toBe(200);
  expect(data.state.participants["actor-participant"].powerAttackManeuver).toEqual({ penalty: 2 });
});

describe("immediate Fortitude in previously bounded damage profiles", () => {
  it.each(["secondary", "multiattack"] as const)(
    "persists %s from a full attack and repeats its exact rolls on transaction retry",
    async (mode) => {
      const { data, transaction, database, actor } = fixture();
      Object.assign(data, { createdAt: new Date(0), updatedAt: new Date(0) });
      const modifierId = mode === "secondary" ? "efeito-secundario" : "multiataque";
      actor.powers[0].modifiers = [{
        id: modifierId,
        modifierId,
        modifier: {
          id: modifierId, name: modifierId, type: "extra", costPerRank: 1, description: "",
        },
      }];
      data.session = applySessionEvent(data.session, {
        type: "apply-condition",
        condition: {
          id: "initial-incapacitation",
          participantId: "first-participant",
          conditionId: "incapacitado",
          label: "Incapacitado",
          components: ["condition"],
          source: "extra-effort-fatigue",
        },
      }).state;
      const abandoned: (typeof data)[] = [];
      database.runTransaction.mockImplementation(async (callback) => {
        await callback({
          ...transaction,
          update: vi.fn((_, patch) => { abandoned.push(patch); }),
        });
        return callback(transaction);
      });
      transaction.update.mockImplementation((_, patch) => Object.assign(data, patch));
      const draws = mode === "secondary"
        ? [0.90, 0, 0.99]
        : [0.90, 0.90, 0, 0.99, 0.99];
      const dice = vi.spyOn(Math, "random").mockReturnValue(0.75);
      for (const value of draws) dice.mockReturnValueOnce(value);
      const input = mode === "secondary"
        ? { mode, powerId: "split-blast", effectId: "dano", targetId: "first-participant" }
        : { mode, powerId: "split-blast", effectId: "dano", targetIds: payload.targetIds };
      const result = await execute(input);
      expect(result.status, await result.text()).toBe(200);
      expect(dice).toHaveBeenCalledTimes(mode === "secondary" ? 3 : 5);
      expect(abandoned).toHaveLength(1);
      expect(abandoned[0].session).toEqual(data.session);
      expect(abandoned[0].state).toEqual(data.state);
      expect(transaction.update).toHaveBeenCalledTimes(1);
      expect(data.version).toBe(2);
      expect(data.state.actionsByParticipant["actor-participant"].standard).toBe(0);
      expect(data.session.participants["first-participant"].conditions.map(x => x.id))
        .toEqual(["initial-incapacitation"]);
    },
  );
});

it.each([[10, 18, "failed"], [12, 20, "resisted"]] as const)(
  "applies the highest stored Inspire once on authenticated Damage resistance: die %i",
  async (die, total, outcome) => {
    const { data, first, transaction } = fixture(undefined, true);
    data.state.participants["actor-participant"].position = { x: 0, y: 0 };
    data.state.participants["first-participant"].position = { x: 10, y: 0 };
    first.attributes = first.attributes.map((field) => field.id === "VIG" ? { ...field, value: 0 } : field);
    first.defenses = { ...first.defenses!, resistencia: 5 };
    data.session = { ...data.session, fortuneScene: { inspirations: [
      { actorId: "second-participant", allyIds: ["first-participant"], rank: 3, active: true },
      { actorId: "minor-support", allyIds: ["first-participant"], rank: 2, active: true },
    ] } };
    Object.assign(data, { createdAt: new Date(0), updatedAt: new Date(0) });
    transaction.update.mockImplementation((_, patch) => Object.assign(data, structuredClone(patch)));
    const roll = vi.spyOn(Math, "random").mockReturnValueOnce(0.75).mockReturnValueOnce((die - 1) / 20 + 0.015);
    const response = await execute({ powerId: payload.powerId, effectId: payload.effectId, targetId: "first-participant" });
    expect(response.status, await response.clone().text()).toBe(200);
    const result = await (response.clone()).json();
    expect(result.summary.resistance).toMatchObject({ total, outcome, difficultyClass: 20 });
    expect(roll).toHaveBeenCalledTimes(2);
    expect(data.session.fortuneScene?.inspirations?.every((entry) => entry.active)).toBe(true);

    mocks.verifyIdToken.mockResolvedValue({ uid: "admin", admin: true });
    for (let turn = 0; turn < 2; turn++) {
      const next = await eventsPOST(new Request("http://localhost/api/encounters/split-api/events", {
        method: "POST", headers: { Authorization: "Bearer test-token", "Content-Type": "application/json" },
        body: JSON.stringify({ event: { type: "advance-turn" } }),
      }), { params: Promise.resolve({ encounterId: "split-api" }) });
      expect(next.status, await next.text()).toBe(200);
    }
    expect(data.state.activeParticipantId).toBe("second-participant");
    expect(data.session.fortuneScene?.inspirations?.map(({ active }) => active)).toEqual([false, true]);
  },
);
