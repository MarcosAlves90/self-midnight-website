import { beforeEach, describe, expect, it, vi } from "vitest";

const mocked = vi.hoisted(() => ({
  documents: new Map<string, Record<string, unknown>>(),
  dice: vi.fn<() => number>(),
  writes: 0,
  queue: Promise.resolve<unknown>(undefined),
}));
vi.mock("node:crypto", async (original) => ({
  ...(await original<typeof import("node:crypto")>()),
  randomInt: mocked.dice,
}));
vi.mock("@/lib/mappers/character-mapper", () => ({
  mapFirestoreToCharacter: (id: string, data: Record<string, unknown>) => ({
    ...data,
    id,
  }),
}));
vi.mock("@/lib/firebaseAdmin", () => {
  class Ref {
    readonly id: string;
    constructor(readonly path: string) {
      this.id = path.split("/").at(-1)!;
    }
    collection(name: string) {
      return new Collection(`${this.path}/${name}`);
    }
    async get() {
      const value = mocked.documents.get(this.path);
      return { id: this.id, exists: value !== undefined, data: () => value };
    }
  }
  class Collection {
    constructor(readonly path: string) {}
    doc(id: string) {
      return new Ref(`${this.path}/${id}`);
    }
    where() {
      return { get: async () => ({ docs: [await this.doc("series").get()] }) };
    }
  }
  return {
    verifyIdToken: async (token: string) => ({ uid: token }),
    getAdminDb: () => ({
      collection: (name: string) => new Collection(name),
      runTransaction: (run: (tx: unknown) => Promise<unknown>) => {
        const work = mocked.queue.then(async () => {
          const pending: [Ref, Record<string, unknown>][] = [];
          const outcome = await run({
            get: (ref: Ref) => ref.get(),
            create: (ref: Ref, value: Record<string, unknown>) => {
              if (mocked.documents.has(ref.path))
                throw new Error("duplicate create");
              pending.push([ref, value]);
            },
            set: (ref: Ref, value: Record<string, unknown>) =>
              pending.push([ref, value]),
            update: (ref: Ref, value: Record<string, unknown>) =>
              pending.push([
                ref,
                { ...mocked.documents.get(ref.path), ...value },
              ]),
          });
          for (const [ref, next] of pending)
            mocked.documents.set(ref.path, structuredClone(next));
          mocked.writes += pending.length;
          return outcome;
        });
        mocked.queue = work.catch(() => undefined);
        return work;
      },
    }),
  };
});

import { GET, POST } from "./route";

const send = (encounterId: string, user: string | null, body?: unknown) => {
  const request = new Request(
    `https://midnight.invalid/api/encounters/${encounterId}/luck`,
    {
      method: body ? "POST" : "GET",
      ...(user ? { headers: { Authorization: `Bearer ${user}` } } : {}),
      ...(body ? { body: JSON.stringify(body) } : {}),
    },
  );
  const context = { params: Promise.resolve({ encounterId }) };
  return body ? POST(request, context) : GET(request, context);
};
const start = (
  id = "a1",
  expectedAdventureId: string | null = null,
  seriesPowerLevel = 10,
) => ({
  action: "start",
  campaignId: "series",
  id,
  expectedAdventureId,
  seriesPowerLevel,
});
const bind = (adventureId = "a1") => ({
  action: "bind",
  campaignId: "series",
  adventureId,
});
const open = (id: string) => ({
  action: "open",
  id,
  participantId: "hero",
  label: "Percepção do perigo",
  modifier: 4,
  difficulty: 20,
});

beforeEach(() => {
  mocked.documents.clear();
  mocked.writes = 0;
  mocked.queue = Promise.resolve();
  mocked.dice.mockReset().mockReturnValue(5);
  mocked.documents.set("campaigns/series", {
    name: "Série",
    ownerUserId: "gm",
    memberUserIds: ["gm", "player", "other"],
    members: [
      { userId: "gm", role: "administrator", characterIds: [] },
      { userId: "player", role: "member", characterIds: ["sheet"] },
      { userId: "other", role: "member", characterIds: [] },
    ],
  });
  mocked.documents.set("users/player/characters/sheet", {
    userId: "player",
    advantages: [{ id: "a", advantageId: "sorte", ranks: 2 }],
  });
  for (const id of ["e1", "e2", "e3"])
    mocked.documents.set(`encounters/${id}`, {
      adminId: "gm",
      participantUserIds: ["player", "other"],
      status: "active",
      version: 1,
      state: {
        id,
        started: true,
        round: 1,
        activeParticipantId: "hero",
        participants: {
          hero: { id: "hero", userId: "player", characterId: "sheet" },
        },
      },
      session: { participants: { hero: { heroPoints: 1 } } },
    });
});

describe("Luck adventure HTTP workflow", () => {
  it("requires authentication, live GM authority and exact server-rolled input", async () => {
    expect((await send("e1", null, start())).status).toBe(401);
    expect((await send("e1", "player", start())).status).toBe(403);
    expect((await send("e1", "gm", { ...start(), remaining: 99 })).status).toBe(
      400,
    );
    expect((await send("e1", "gm", start("a1", null, 3))).status).toBe(200);
    expect((await send("e1", "gm", bind())).status).toBe(200);
    expect((await send("e1", "gm", open("too-many-ranks"))).status).toBe(409);
    expect(mocked.dice).not.toHaveBeenCalled();
  });

  it("charges only Luck, once per round, and replays simultaneous decisions without rerolling", async () => {
    expect((await send("e1", "gm", start())).status).toBe(200);
    expect((await send("e1", "gm", bind())).status).toBe(200);
    expect((await send("e1", "player", open("r1"))).status).toBe(403);
    const opened = await (await send("e1", "gm", open("r1"))).json();
    expect(opened.roll).toMatchObject({
      initialD20: 5,
      total: 9,
      remaining: 2,
    });
    expect(opened.roll).not.toHaveProperty("difficulty");
    expect(opened.roll).not.toHaveProperty("outcome");
    expect(
      (await send("e1", "other", { action: "luck", id: "r1" })).status,
    ).toBe(403);
    expect(
      (await send("e1", "player", { action: "luck", id: "r1", d20: 20 }))
        .status,
    ).toBe(400);
    mocked.dice.mockClear().mockReturnValue(8);
    const decision = { action: "luck", id: "r1" };
    const writesBefore = mocked.writes;
    const [one, two] = await Promise.all([
      send("e1", "player", decision),
      send("e1", "player", decision),
    ]);
    expect(one.status).toBe(200);
    expect(two.status).toBe(200);
    const [result, replay] = await Promise.all([one.json(), two.json()]);
    expect(result.roll).toMatchObject({
      rerolledD20: 8,
      finalD20: 18,
      total: 22,
      remaining: 1,
      outcome: "success",
    });
    expect(replay.roll).toEqual(result.roll);
    expect(replay.replay).toBe(true);
    expect(mocked.dice).toHaveBeenCalledTimes(1);
    expect(mocked.writes).toBe(writesBefore + 2);
    expect(mocked.documents.get("encounters/e1")?.session).toEqual({
      participants: { hero: { heroPoints: 1 } },
    });
    expect((await send("e1", "gm", open("r2"))).status).toBe(200);
    expect(
      (await send("e1", "player", { action: "luck", id: "r2" })).status,
    ).toBe(409);
    expect(
      (await send("e1", "player", { action: "keep", id: "r2" })).status,
    ).toBe(200);
  });

  it("keeps the budget shared by encounters and refreshes only on an explicit new adventure", async () => {
    await send("e1", "gm", start());
    await send("e1", "gm", bind());
    await send("e1", "gm", open("r1"));
    await send("e1", "player", { action: "luck", id: "r1" });
    for (const [key, value] of mocked.documents)
      mocked.documents.set(key, JSON.parse(JSON.stringify(value)));
    expect((await (await send("e1", "player")).json()).roll.remaining).toBe(1);
    expect((await send("e2", "gm", bind())).status).toBe(200);
    expect(
      (await (await send("e2", "gm", open("r2"))).json()).roll.remaining,
    ).toBe(1);
    expect(
      (await send("e2", "player", { action: "luck", id: "r2" })).status,
    ).toBe(200);
    expect((await send("e3", "gm", start("a2", null))).status).toBe(409);
    expect((await send("e3", "gm", start("a2", "a1"))).status).toBe(200);
    expect((await send("e2", "gm", open("stale"))).status).toBe(409);
    expect((await (await send("e3", "gm", start())).json()).replay).toBe(true);
    expect((await send("e3", "gm", bind("a2"))).status).toBe(200);
    expect(
      (await (await send("e3", "gm", open("new"))).json()).roll.remaining,
    ).toBe(2);
  });
});

describe("Luck adventure concurrency", () => {
  it("does not overspend when two different encounter rolls compete for the last Luck use", async () => {
    mocked.documents.set("users/player/characters/sheet", {
      userId: "player",
      advantages: [{ id: "a", advantageId: "sorte", ranks: 1 }],
    });
    expect((await send("e1", "gm", start())).status).toBe(200);
    expect((await send("e1", "gm", bind())).status).toBe(200);
    expect((await send("e2", "gm", bind())).status).toBe(200);
    expect((await send("e1", "gm", open("first"))).status).toBe(200);
    expect((await send("e2", "gm", open("second"))).status).toBe(200);
    mocked.dice.mockClear().mockReturnValue(9);
    const before = mocked.writes;
    const responses = await Promise.all([
      send("e1", "player", { action: "luck", id: "first" }),
      send("e2", "player", { action: "luck", id: "second" }),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([
      200, 409,
    ]);
    expect(mocked.dice).toHaveBeenCalledTimes(1);
    expect(mocked.writes).toBe(before + 2);
    expect((await (await send("e2", "player")).json()).roll.remaining).toBe(0);
  });
});

it("does not use a stale pending roll, and permits another use on the next round", async () => {
  expect((await send("e1", "gm", start())).status).toBe(200);
  expect((await send("e1", "gm", bind())).status).toBe(200);
  expect((await send("e1", "gm", open("used"))).status).toBe(200);
  expect(
    (await send("e1", "player", { action: "luck", id: "used" })).status,
  ).toBe(200);
  expect((await send("e1", "gm", open("stale"))).status).toBe(200);
  const encounter = mocked.documents.get("encounters/e1")!;
  mocked.documents.set("encounters/e1", {
    ...encounter,
    state: { ...(encounter.state as object), round: 2 },
  });
  mocked.dice.mockClear();
  expect(
    (await send("e1", "player", { action: "luck", id: "stale" })).status,
  ).toBe(409);
  expect(mocked.dice).not.toHaveBeenCalled();
  expect((await send("e1", "gm", open("fresh"))).status).toBe(200);
  const result = await send("e1", "player", { action: "luck", id: "fresh" });
  expect(result.status).toBe(200);
  expect((await result.json()).roll.remaining).toBe(0);
});
