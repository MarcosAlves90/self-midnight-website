import { afterEach, describe, expect, it, vi } from "vitest";
import { createEncounterState } from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";

const mocks = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  getAdminDb: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => mocks);
vi.mock("@/lib/mappers/character-mapper", () => ({
  mapFirestoreToCharacter: (_id: string, data: unknown) => data,
}));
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

function fixture(conditionId?: string) {
  const state = {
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
  const initialSession = createSessionState();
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
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
  const getStored = () => ({ id: "combat", exists: true, data: () => data });
  const getSheet = () => ({ id: "sheet", exists: true, data: () => sheet });
  const collection = (name: string) => ({
    doc: () =>
      name === "encounters"
        ? { get: getStored }
        : {
            collection: () => ({ doc: () => ({ get: getSheet }) }),
          },
  });
  const update = vi.fn((_ref: unknown, patch: Partial<typeof data>) => {
    data = { ...data, ...patch };
  });
  const tx = { get: (ref: { get: () => unknown }) => ref.get(), update };
  let tail: Promise<unknown> = Promise.resolve();
  const runTransaction = (
    work: (transaction: typeof tx) => Promise<unknown>,
  ) => {
    const scheduled = tail.then(() => work(tx));
    tail = scheduled.catch(() => undefined);
    return scheduled;
  };
  mocks.verifyIdToken.mockResolvedValue({ uid: "player" });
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
});

describe("Dynamic Alternate Effects API", () => {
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
