import { EFFECTS } from "@/lib/powers/effects";
import {
  resistanceCharacter,
  resistanceFixture,
} from "@/modules/encounter-session-state/application/extra-effort-resistance.fixture";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { applySessionEvent } from "@/modules/session-state";
import { afterEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  getAdminDb: vi.fn(),
  randomInt: vi.fn(() => 19),
}));
vi.mock("@/lib/firebaseAdmin", () => mock);
vi.mock("node:crypto", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:crypto")>()),
  randomInt: mock.randomInt,
}));
import { POST } from "./route";

function fixture(atWrap: boolean, missingCharacter = false, asleep = false, retry = false, diehard = false, immortalityRank?: number, hearingOnly = false) {
  vi.stubEnv("ENCOUNTER_ARCHIVE_SECRET", "");
  let stored = resistanceFixture(false, false);
  let session = applySessionEvent(stored.session!, {
    type: "apply-condition",
    condition: {
      id: "damage-4:dying",
      participantId: "target",
      conditionId: "moribundo",
      label: "Moribundo",
      components: ["condition"],
      source: "damage",
      ...(diehard || immortalityRank ? { failureDegrees: 2 } : {}),
    },
  }).state;
  session = applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "independent-incapacity",
      participantId: "target",
      conditionId: "incapacitado",
      label: "Incapacitado",
      components: ["condition"],
      source: "fatigue",
    },
  }).state;
  session = applySessionEvent(session, {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id: "caster-loss",
      participantId: "caster",
      traitId: "forca",
      points: 3,
      maximum: 3,
      source: "weaken",
    },
  }).state;
  if (asleep) {
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "sleep-from-affliction",
        participantId: "target",
        conditionId: "adormecido",
        label: "Adormecido",
        components: ["condition"],
        source: "power:sleep:effect:aflicao",
      },
    }).state;
  }
  stored = {
    ...stored,
    state: atWrap
      ? applyEncounterEvent(stored.state, { type: "advance-turn" }).state
      : stored.state,
    session,
  };
  if (hearingOnly) {
    stored.tabletop = true;
    stored.state = applyEncounterEvent(applyEncounterEvent(stored.state, {
      type: "set-position", participantId: "target", position: { x: 0, y: 0 },
    }).state, { type: "set-position", participantId: "caster", position: { x: 20, y: 0 } }).state;
    const target = stored.session!.participants.target;
    stored.session = { ...stored.session!, participants: { ...stored.session!.participants, target: {
      ...target, conditions: target.conditions.filter(({ id }) => id === "sleep-from-affliction"),
    } } };
  }
  const reference = { id: stored.id };
  const lock = { id: "test-erasure-lock" };
  const sheet = { id: "char-target" };
  const baseCharacter = resistanceCharacter();
  const character = {
    ...baseCharacter,
    defenses: { ...baseCharacter.defenses, fortitude: immortalityRank ? -30 : retry || diehard ? 0 : 30 },
    ...(immortalityRank ? { powers: [{ id: "returned", name: "Immortality", rank: immortalityRank,
      effects: EFFECTS.filter(({ id }) => id === "imortalidade"), descriptors: [], modifiers: [] }] } : {}),
    ...(diehard ? { advantages: [{ id: "diehard", advantageId: "duro_de_matar", ranks: 1 }] } : {}),
  };
  const loadSheet = vi.fn();
  const update = vi.fn((_: unknown, patch: Partial<typeof stored>) => {
    stored = { ...stored, ...patch };
  });
  const get = (target: unknown) => {
        if (target === lock) return { exists: false, data: () => undefined };
        if (target === sheet) {
          loadSheet();
          return { id: sheet.id, exists: !missingCharacter, data: () => character };
        }
        if (target !== reference) throw new Error("Unexpected test document");
        return { id: reference.id, exists: true, data: () => stored };
      };
  const abandonedPatches: Partial<typeof stored>[] = [];
  mock.getAdminDb.mockReturnValue({
    collection: (name: string) => {
      if (name === "privateAccountErasureLocks") return { doc: () => lock };
      if (name === "encounters") return { doc: () => reference };
      if (name === "users") return {
        doc: (ownerId: string) => ({
          collection: (sub: string) => ({
            doc: (id: string) => {
              expect([ownerId, sub, id]).toEqual(["owner-1", "characters", "char-target"]);
              return sheet;
            },
          }),
        }),
      };
      throw new Error("Unexpected test collection " + name);
    },
    runTransaction: async (callback: (tx: unknown) => Promise<unknown>) => {
      if (retry) await callback({
        get,
        update: (_reference: unknown, patch: Partial<typeof stored>) => {
          abandonedPatches.push(patch);
        },
      });
      return callback({ get, update });
    },
  });
  return { update, loadSheet, abandonedPatches, read: () => stored };
}

function send(event: object, uid = "admin") {
  mock.verifyIdToken.mockResolvedValueOnce({
    uid: uid === "former-admin" ? "admin" : uid,
    admin: uid === "admin" || uid === "other-admin",
  });
  return POST(new Request("http://test.invalid/api/encounters/encounter-1/events", {
    method: "POST",
    headers: { authorization: "Bearer test", "content-type": "application/json" },
    body: JSON.stringify({ event }),
  }), { params: Promise.resolve({ encounterId: "encounter-1" }) });
}

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("recovery-cycle turn events", () => {
  it("allows only the GM to advance fictional time and rejects replay and forged fields", async () => {
    const { read, update } = fixture(true, false, false, false, false, 19);
    const random = vi.spyOn(Math, "random").mockReturnValue(0.04);
    try {
      expect((await send({ type: "advance-turn", expectedVersion: 3 })).status).toBe(200);
      const death = read().state.immortality?.pending[0];
      expect(death).toMatchObject({ participantId: "target", due: { kind: "scene-time" } });
      const event = { type: "advance-immortality-scene-clock", expectedVersion: read().version, elapsedSeconds: 6 };
      expect((await send(event, "owner-1")).status).toBe(403);
      expect((await send({ ...event, elapsedSeconds: 0 })).status).toBe(400);
      expect((await send({ ...event, elapsedSeconds: 0.5 })).status).toBe(400);
      expect((await send({ ...event, powerId: "forged" })).status).toBe(400);
      expect((await send({ type: "clear-immortality-limitation", expectedVersion: read().version,
        participantId: "target", deathConditionId: death!.deathConditionId })).status).toBe(409);
      expect(update).toHaveBeenCalledTimes(1);
      expect((await send({ ...event, elapsedSeconds: 5 })).status).toBe(200);
      expect(read().state.immortality?.pending).toHaveLength(1);
      expect((await send(event)).status).toBe(409);
      expect((await send({ ...event, expectedVersion: read().version, elapsedSeconds: 1 })).status).toBe(200);
      expect(read().state.immortality?.pending).toEqual([]);
      expect(read().session?.participants.target.heroPoints).toBe(0);
      expect(update).toHaveBeenCalledTimes(3);
    } finally { random.mockRestore(); }
  });

  it.each([
    [{ type: "advance-turn", expectedVersion: 3 }, 2],
    [{ type: "delay-turn", participantId: "caster", expectedVersion: 3 }, 3],
  ] as const)("settles the round once on %o and keeps own-turn recovery separate", async (event, weakenPoints) => {
    const { update, loadSheet, read } = fixture(true);
    const response = await send(event);
    expect(response.status, await response.text()).toBe(200);
    expect(read().state.round).toBe(2);
    const targetConditions = read().session?.participants.target.conditions;
    expect(targetConditions).not.toContainEqual(expect.objectContaining({ id: "damage-4:dying" }));
    expect(targetConditions).toContainEqual(expect.objectContaining({ id: "independent-incapacity" }));
    expect(read().session?.participants.caster.weakenedTraits?.[0].points).toBe(weakenPoints);
    expect(loadSheet).toHaveBeenCalledTimes(1);
    expect((await send(event)).status).toBe(409);
    expect(update).toHaveBeenCalledTimes(1);
    expect(loadSheet).toHaveBeenCalledTimes(1);
  });

  it("schedules a live death and clears it on the following round once, across a reload", async () => {
    const { read } = fixture(true, false, false, false, false, 20);
    const random = vi.spyOn(Math, "random").mockReturnValue(0.04);
    try {
      expect((await send({ type: "advance-turn", expectedVersion: 3 })).status).toBe(200);
      const stored = read();
      expect(stored.session?.participants.target.conditions.some(({ conditionId }) => conditionId === "morto")).toBe(true);
      expect(stored.state.immortality?.pending).toMatchObject([{ participantId: "target", powerId: "returned" }]);
      stored.state = JSON.parse(JSON.stringify(stored.state));
      for (let n = 0; read().state.round < 3 && n < 4; n++) {
        expect((await send({ type: "advance-turn", expectedVersion: read().version })).status).toBe(200);
      }
      expect(read().state.round).toBe(3);
      expect(read().state.immortality?.pending).toEqual([]);
      expect(read().session?.participants.target.heroPoints).toBe(0);
      expect(read().session?.participants.target.conditions.map(({ id }) => id)).toContain("independent-incapacity");
      expect(read().session?.participants.target.conditions.some(({ conditionId }) => conditionId === "morto")).toBe(false);
    } finally { random.mockRestore(); }
  });

  it("keeps the periodic Fortitude result stable across a Firestore retry", async () => {
    const { read, update, abandonedPatches } = fixture(true, false, false, true);
    const randomness = vi.spyOn(Math, "random").mockReturnValueOnce(0.04).mockReturnValue(0.99);
    try {
      expect((await send({ type: "advance-turn", expectedVersion: 3 })).status).toBe(200);
      expect(abandonedPatches).toHaveLength(1);
      expect(abandonedPatches[0].session).toEqual(read().session);
      expect(update).toHaveBeenCalledTimes(1);
      expect(randomness).toHaveBeenCalledTimes(1);
    } finally {
      randomness.mockRestore();
    }
  });

  it.each([
    { type: "advance-turn", expectedVersion: 3 },
    { type: "delay-turn", participantId: "caster", expectedVersion: 3 },
  ])("stabilizes a Diehard character instead of rolling Fortitude on %o", async (event) => {
    const { read, update, abandonedPatches } = fixture(true, false, false, true, true);
    const random = vi.spyOn(Math, "random").mockReturnValue(0.04);
    try {
      const result = await send(event);
      expect(result.status, await result.text()).toBe(200);
      expect(read().state.round).toBe(2);
      const conditions = read().session?.participants.target.conditions;
      expect(conditions).not.toContainEqual(expect.objectContaining({ conditionId: "moribundo" }));
      expect(conditions).not.toContainEqual(expect.objectContaining({ conditionId: "morto" }));
      expect(conditions).toContainEqual(expect.objectContaining({ id: "independent-incapacity" }));
      expect(abandonedPatches[0].session).toEqual(read().session);
      expect((await send(event)).status).toBe(409);
      expect(update).toHaveBeenCalledTimes(1);
    } finally { random.mockRestore(); }
  });

  it("requires a confirmed wake trigger from the GM and preserves independent conditions", async () => {
    const { read, update } = fixture(false, false, true);
    const command = {
      type: "wake-sleeper",
      participantId: "target",
      reason: "outside-hearing",
      expectedVersion: 3,
    };
    expect((await send(command, "owner-1")).status).toBe(403);
    expect((await send({ ...command, reason: "hearing-perception", hearingDegrees: 3 })).status).toBe(400);
    expect((await send({ ...command, expectedVersion: 2 })).status).toBe(409);
    expect(update).not.toHaveBeenCalled();

    expect((await send(command)).status).toBe(409);
    expect(update).not.toHaveBeenCalled();
    const suddenMovement = { type: command.type, participantId: command.participantId,
      expectedVersion: command.expectedVersion, reason: "sudden-movement" };
    expect((await send(suddenMovement)).status).toBe(200);
    expect(read().session?.participants.target.conditions.map(({ id }) => id)).toEqual([
      "affliction-stage", "damage-4:dying", "independent-incapacity",
    ]);
    expect((await send(command)).status).toBe(409);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("rolls hearing server-side once across transaction retry and persists a failed awakening", async () => {
    const { read, update, loadSheet, abandonedPatches } = fixture(false, false, true, true, false, undefined, true);
    const command = { type: "roll-wake-hearing", participantId: "target", sourceParticipantId: "caster",
      expectedVersion: 3, barrier: "wall", subtle: true };
    expect((await send(command, "owner-1")).status).toBe(403);
    expect((await send(command, "former-admin")).status).toBe(403);
    expect((await send({ ...command, degrees: 3 })).status).toBe(400);
    expect((await send({ ...command, expectedVersion: 2 })).status).toBe(409);
    expect(mock.randomInt).not.toHaveBeenCalled();
    expect(loadSheet).not.toHaveBeenCalled();
    const result = await send(command, "other-admin");
    expect(result.status, await result.text()).toBe(200);
    expect(mock.randomInt).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(1);
    expect(read().version).toBe(4);
    expect(read().state.lastWakeHearing).toMatchObject({ participantId: "target", woke: false, difficulty: 35 });
    expect(abandonedPatches[0].state?.lastWakeHearing).toEqual(read().state.lastWakeHearing);
    expect(JSON.stringify(read().state.lastWakeHearing)).not.toContain("char-target");
    expect((await send(command)).status).toBe(409);
    expect(mock.randomInt).toHaveBeenCalledTimes(1);
  });

  it("does not roll mid-round or invent a defense for a missing sheet", async () => {
    const { read, loadSheet } = fixture(false, true);
    expect((await send({ type: "advance-turn", expectedVersion: 3 })).status).toBe(200);
    expect(loadSheet).not.toHaveBeenCalled();
    expect((await send({ type: "advance-turn", expectedVersion: 4 })).status).toBe(200);
    expect(loadSheet).toHaveBeenCalledTimes(1);
    expect(read().session?.participants.target.conditions).toContainEqual(
      expect.objectContaining({ id: "damage-4:dying", conditionId: "moribundo" }),
    );
  });
});

describe("defend and attack circumstances through the encounter route", () => {
  it("uses the participant's own turn and persists/rejects a stale Defend command", async () => {
    const { read, update } = fixture(false);
    const stored = read();
    for (const conditionId of ["damage-4:dying", "independent-incapacity"]) {
      stored.session = applySessionEvent(stored.session!, { type: "remove-condition", participantId: "target", conditionInstanceId: conditionId }).state;
    }
    const command = { type: "begin-defend", participantId: "target", expectedVersion: 3 };
    expect((await send(command, "caster-1")).status).toBe(403);
    const result = await send(command, "owner-1");
    expect(result.status, await result.text()).toBe(200);
    expect(read().state.participants.target.defending).toBe(true);
    expect(read().state.actionsByParticipant.target.standard).toBe(0);
    expect((await send(command, "owner-1")).status).toBe(409);
    expect(update).toHaveBeenCalledTimes(1);
  });
  it("persists only typed GM visibility judgments and rejects stale revisions", async () => {
    const { read, update } = fixture(false);
    read().state.participants.target.position = { x: 0, y: 0 };
    read().state.participants.caster.position = { x: 10, y: 0 };
    const command = {
      type: "set-direct-attack-visibility", attackerId: "target", targetId: "caster",
      cover: "partial", concealment: "known-location", expectedVersion: 3,
    };
    expect((await send(command, "owner-1")).status).toBe(403);
    expect((await send({ ...command, cover: "forged" })).status).toBe(400);
    expect((await send({ ...command, position: { x: 44, y: 21 } })).status).toBe(400);
    const result = await send(command);
    expect(result.status, await result.text()).toBe(200);
    expect(read().state.directAttackVisibility).toEqual([
      { attackerId: "target", targetId: "caster", cover: "partial", concealment: "known-location",
        attackerPosition: { x: 0, y: 0 }, targetPosition: { x: 10, y: 0 } },
    ]);
    expect((await send(command)).status).toBe(409);
    expect(update).toHaveBeenCalledTimes(1);
  });
});
