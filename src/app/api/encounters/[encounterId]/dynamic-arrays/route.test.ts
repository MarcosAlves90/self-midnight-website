import { afterEach, describe, expect, it, vi } from "vitest";
import { openEncounterArchive } from "@/lib/encounter-archive/archive";
import { exportCurrentEncounterArchive } from "@/lib/encounter-archive/storage";
import { getAdminDb } from "@/lib/firebaseAdmin";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";

const mocks = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  getAdminDb: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => mocks);
vi.mock("@/lib/mappers/character-mapper", () => ({
  mapFirestoreToCharacter: (_id: string, data: unknown) => data,
}));
import { mapStoredEncounter } from "../../encounter-document";
import { POST as postEvent } from "../events/route";
import { GET, POST } from "./route";

const primary = {
  id: "base",
  name: "Laser",
  rank: 10,
  descriptors: [],
  effects: [
    {
      id: "dano",
      name: "Dano",
      baseCost: 1,
      description: "",
      duration: "instantaneo",
      action: "padrao",
      range: "perto",
      category: "ataque",
    },
  ],
  modifiers: [
    {
      id: "dynamic",
      modifierId: "efeito-alternativo-dinamico",
      modifier: {
        id: "efeito-alternativo-dinamico",
        isFlat: true,
        costPerRank: 2,
      },
    },
  ],
};
const sheet = {
  id: "sheet",
  userId: "player",
  powers: [
    { ...primary, alternatives: [{ ...primary, id: "alt", name: "Pulso" }] },
  ],
};
const entry = (powerId: string, rank: number) => ({
  powerId,
  effectId: "dano",
  rank,
});

function fixture(
  conditionId?: string,
  ownerOnly = false,
  character: { id: string; userId: string; powers: readonly unknown[] } = sheet,
) {
  let state = {
    ...createEncounterState("combat"),
    started: true,
    activeParticipantId: "hero",
    round: 1,
    participants: {
      hero: {
        id: "hero",
        userId: "player",
        characterId: "sheet",
        initiative: 15,
        label: "Hero",
      },
    },
  };
  let initialSession = createSessionState();
  if (ownerOnly) {
    const setup = applyEncounterEvent(createEncounterState("combat"), {
      type: "add-participant",
      participant: state.participants.hero,
    }).state;
    const started = applyEncounterEvent(setup, {
      type: "start-encounter",
    }).state;
    state = {
      ...started,
      round: 1,
      activeParticipantId: "hero",
      participants: { hero: state.participants.hero },
    };
    initialSession = applySessionEvent(initialSession, {
      type: "register-participant",
      participantId: "hero",
      kind: "character",
    }).state;
  }
  const session =
    conditionId === undefined
      ? initialSession
      : applySessionEvent(initialSession, {
          type: "apply-condition",
          condition: {
            id: "condition-1",
            participantId: "hero",
            conditionId,
            label: conditionId,
            components: ["action"],
          },
        }).state;
  let data = {
    state,
    session,
    version: 1,
    status: "active",
    ...(ownerOnly ? { adminId: "player", participantUserIds: ["player"] } : {}),
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
  const getStored = () => ({ id: "combat", exists: true, data: () => data });
  const getSheet = () => ({ id: "sheet", exists: true, data: () => character });
  let archive: { file: string } | undefined;
  const archiveRef = { get: () => ({ data: () => archive }) };
  const collection = (name: string) => ({
    doc: () =>
      name === "encounters"
        ? { get: getStored }
        : name === "encounterArchives"
          ? archiveRef
          : name === "privateAccountErasureLocks"
            ? { get: () => ({ exists: false, data: () => undefined }) }
            : {
                collection: () => ({ doc: () => ({ get: getSheet }) }),
              },
  });
  const update = vi.fn((_ref: unknown, patch: Partial<typeof data>) => {
    data = { ...data, ...patch };
  });
  function transaction() {
    let wrote = false;
    return {
      get: (ref: { get: () => unknown }) => {
        if (wrote) throw new Error("Firestore reads must precede writes");
        return ref.get();
      },
      update: (_ref: unknown, patch: Partial<typeof data>) => {
        wrote = true;
        update(_ref, patch);
      },
      set: (ref: unknown, record: { file: string }) => {
        expect(ref).toBe(archiveRef);
        wrote = true;
        archive = record;
      },
    };
  }
  let tail: Promise<unknown> = Promise.resolve();
  const runTransaction = (
    work: (tx: ReturnType<typeof transaction>) => Promise<unknown>,
  ) => {
    const scheduled = tail.then(() => work(transaction()));
    tail = scheduled.catch(() => undefined);
    return scheduled;
  };
  mocks.verifyIdToken.mockResolvedValue({ uid: "player", admin: ownerOnly });
  mocks.getAdminDb.mockReturnValue({ collection, runTransaction });
  return { update, getData: () => data };
}
const context = { params: Promise.resolve({ encounterId: "combat" }) };
function post(body: unknown) {
  return POST(
    new Request("http://localhost", {
      method: "POST",
      body: JSON.stringify(body),
      headers: {
        authorization: "Bearer test",
        "content-type": "application/json",
      },
    }),
    context,
  );
}
function get() {
  return GET(
    new Request("http://localhost", {
      headers: { authorization: "Bearer test" },
    }),
    context,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("Dynamic Alternate Effects API", () => {
  it("keeps owner-only signed history contiguous across an allocation and later turns", async () => {
    const owner = "player";
    const secret = "a 32-byte minimum test key for dynamic array archives";
    vi.stubEnv("ENCOUNTER_ARCHIVE_SECRET", secret);
    const { getData } = fixture(undefined, true);

    async function advanceTurn() {
      const response = await postEvent(
        new Request("http://localhost/api/encounters/combat/events", {
          method: "POST",
          headers: { Authorization: "Bearer test" },
          body: JSON.stringify({ event: { type: "advance-turn" } }),
        }),
        context,
      );
      expect(response.status, await response.text()).toBe(200);
    }
    async function exportHistory() {
      const archive = await exportCurrentEncounterArchive(
        getAdminDb(),
        mapStoredEncounter("combat", getData()),
        owner,
        secret,
      );
      return openEncounterArchive(archive, owner, secret);
    }

    await advanceTurn();
    const before = await exportHistory();
    expect(before.archive.checkpoint.revision).toBe(1);
    expect(before.current.revision).toBe(2);

    const allocated = await post({
      arrayId: "base",
      encounterVersion: 2,
      entries: [entry("alt", 3)],
    });
    expect(allocated.status, await allocated.text()).toBe(200);

    const after = await exportHistory();
    expect(after.archive.checkpoint).toEqual(before.archive.checkpoint);
    expect(after.archive.events).toMatchObject([
      { action: "advance-turn", frame: { revision: 2 } },
      {
        action: "allocate-dynamic-array",
        frame: {
          revision: 3,
          author: owner,
          state: {
            dynamicArrayHistory: [
              { actorId: "hero", entries: [entry("alt", 3)] },
            ],
          },
        },
      },
    ]);

    await advanceTurn();
    const continued = await exportHistory();
    expect(continued.archive.checkpoint).toEqual(before.archive.checkpoint);
    expect(continued.archive.events).toMatchObject([
      { action: "advance-turn", frame: { revision: 2 } },
      { action: "allocate-dynamic-array", frame: { revision: 3 } },
      { action: "advance-turn", frame: { revision: 4 } },
    ]);
  });

  it("rejects an over-budget allocation before RNG, actions or transaction update", async () => {
    const { update, getData } = fixture();
    const random = vi.spyOn(Math, "random");
    const before = structuredClone(getData());
    const response = await post({
      arrayId: "base",
      encounterVersion: 1,
      entries: [entry("base", 7), entry("alt", 4)],
    });
    expect(response.status).toBe(400);
    expect((await response.json()).message).toMatch(/pool/);
    expect(update).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();
    expect(getData()).toEqual(before);
  });

  it.each(["atordoado", "adormecido"])(
    "disables redistribution and rejects %s without writing or advancing version",
    async (conditionId) => {
      const { update, getData } = fixture(conditionId);
      const before = structuredClone(getData());
      const response = await post({
        arrayId: "base",
        encounterVersion: 1,
        entries: [entry("alt", 3)],
      });
      expect(response.status).toBe(400);
      const { message } = await response.json();
      expect(message).toMatch(/ações livres/);
      expect(update).not.toHaveBeenCalled();
      expect(getData()).toEqual(before);
      const options = await get();
      expect(options.status).toBe(200);
      expect(await options.json()).toMatchObject({
        version: 1,
        arrays: [{ canChange: false, changeBlockedReason: message }],
      });
    },
  );

  it("allows a dazed actor's free allocation without consuming action budgets", async () => {
    const { getData } = fixture("tonto");
    const budgets = getData().state.actionsByParticipant;
    const options = await get();
    expect(await options.json()).toMatchObject({
      arrays: [{ canChange: true }],
    });
    const response = await post({
      arrayId: "base",
      encounterVersion: 1,
      entries: [entry("alt", 3)],
    });
    expect(response.status).toBe(200);
    const { encounter } = await response.json();
    expect(encounter.version).toBe(2);
    expect(encounter.state.actionsByParticipant).toEqual(budgets);
  });

  it("commits only one concurrent allocation and returns its history and option state on reload", async () => {
    const { update } = fixture();
    const [first, second] = await Promise.all([
      post({
        arrayId: "base",
        encounterVersion: 1,
        entries: [entry("base", 4), entry("alt", 6)],
      }),
      post({
        arrayId: "base",
        encounterVersion: 1,
        entries: [entry("alt", 4)],
      }),
    ]);
    const success = [first, second].find((response) => response.status === 200);
    expect([first.status, second.status].sort()).toEqual([200, 409]);
    expect(update).toHaveBeenCalledTimes(1);
    const record = (await success?.json()).encounter.state
      .dynamicArrayHistory[0];
    const afterReload = await get();
    expect(afterReload.status).toBe(200);
    expect(await afterReload.json()).toMatchObject({
      version: 2,
      arrays: [
        { entries: record.entries, spent: record.points, canChange: false },
      ],
    });
  });
});

describe("Static Alternate Effects API", () => {
  it("persists one versioned free switch and rejects a stale write", async () => {
    const base = { ...primary, descriptors: ["energy"], modifiers: [] };
    const character = { ...sheet, powers: [
      { ...base, alternatives: [{ ...base, id: "alt", name: "Pulso", rank: 4 }] },
    ] };
    const { update, getData } = fixture(undefined, false, character);
    const before = await get();
    expect(before.status).toBe(200);
    expect(await before.json()).toMatchObject({
      version: 1, arrays: [],
      staticArrays: [{ activeMemberId: "base", canSelect: true }],
    });
    const input = { mode: "static", arrayId: "base", memberId: "alt", encounterVersion: 1 };
    const [first, retry] = await Promise.all([post(input), post(input)]);
    expect([first.status, retry.status].sort()).toEqual([200, 409]);
    expect(update).toHaveBeenCalledTimes(1);
    expect(getData().state).toMatchObject({
      staticArraySelections: [{ actorId: "hero", arrayId: "base", memberId: "alt", round: 1 }],
    });
    const latest = await get();
    expect(await latest.json()).toMatchObject({
      version: 2, staticArrays: [{ activeMemberId: "alt", canSelect: false }],
    });
    const noop = await post({ ...input, encounterVersion: 2 });
    expect(noop.status).toBe(200);
    expect((await noop.json()).encounter.version).toBe(2);
    expect(update).toHaveBeenCalledTimes(1);
  });
});

describe("Static array archive", () => {
  it("replays the selected member across a later turn in an authenticated archive", async () => {
    const secret = "a 32-byte minimum test key for static array archives";
    vi.stubEnv("ENCOUNTER_ARCHIVE_SECRET", secret);
    const base = { ...primary, descriptors: ["energy"], modifiers: [] };
    const { getData } = fixture(undefined, true, { ...sheet, powers: [
      { ...base, alternatives: [{ ...base, id: "alt", name: "Pulso", rank: 4 }] },
    ] });
    const switched = await post({ mode: "static", arrayId: "base", memberId: "alt", encounterVersion: 1 });
    expect(switched.status, await switched.text()).toBe(200);
    const advance = await postEvent(
      new Request("http://localhost/api/encounters/combat/events", {
        method: "POST",
        headers: { Authorization: "Bearer test" },
        body: JSON.stringify({ event: { type: "advance-turn" } }),
      }),
      context,
    );
    expect(advance.status, await advance.text()).toBe(200);
    const archive = await exportCurrentEncounterArchive(
      getAdminDb(), mapStoredEncounter("combat", getData()), "player", secret,
    );
    const replayed = openEncounterArchive(archive, "player", secret);
    expect(replayed.archive.events.map((event) => event.action)).toEqual([
      "select-static-array", "advance-turn",
    ]);
    expect(replayed.current.state).toMatchObject({
      staticArraySelections: [{ actorId: "hero", memberId: "alt", round: 1 }],
    });
  });
});
