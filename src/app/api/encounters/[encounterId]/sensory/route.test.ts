import { afterEach, expect, it, vi } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

const mocks = vi.hoisted(() => ({ getAdminDb: vi.fn(), verifyIdToken: vi.fn(), randomInt: vi.fn() }));
vi.mock("node:crypto", async (original) => ({ ...(await original<typeof import("node:crypto")>()), randomInt: mocks.randomInt }));
vi.mock("@/lib/firebaseAdmin", () => mocks);
import { GET, POST } from "./route";

function rig() {
  const { actor, holder, encounter: state, session } = disarmFixture();
  actor.powers = [{ id: "psy", name: "Psi", rank: 1, modifiers: [], descriptors: [],
    effects: EFFECTS.filter(({ id }) => id === "comunicacao"),
    effectOptions: { comunicacao: { encounterSensoryScope: "mental" } } },
    { id: "remote", name: "Sentido Remoto", rank: 1, modifiers: [], descriptors: [],
      effects: EFFECTS.filter(({ id }) => id === "sentido-remoto"),
      effectOptions: { "sentido-remoto": { encounterSensoryScope: "visual", ppCost: 2 } } },
    { id: "mind", name: "Leitura", rank: 8, modifiers: [], descriptors: [],
      effects: EFFECTS.filter(({ id }) => id === "leitura-mental") }];
  const record: EncounterDocument = {
    id: state.id, title: "Teste", version: 4, adminId: "gm", status: "active",
    participantUserIds: ["actor", "holder", "observer"], state, session, createdAt: new Date(0), updatedAt: new Date(0),
  };
  const rows = new Map<string, object>([
    [`encounters/${record.id}`, record],
    [`users/actor/characters/${actor.id}`, actor],
    [`users/holder/characters/${holder.id}`, holder],
  ]);
  const doc = (prefix: string, id: string) => ({
    path: `${prefix}/${id}`, id, collection: (name: string) => collection(`${prefix}/${id}/${name}`),
  });
  const collection = (prefix: string) => ({
    doc: (id: string) => doc(prefix, id),
    where: (field: string, op: string, value: unknown) => ({
      limit: (limit: number) => ({ path: prefix, id: prefix, field, op, value, limit }),
    }),
  });
  const tx = {
    get: vi.fn(async (ref: { path: string; id: string; field?: string; value?: unknown; limit?: number }) => {
      if (ref.field) {
        const field = ref.field;
        const docs = [...rows.entries()].filter(([path, row]) =>
          path.startsWith(ref.path + "/") && (row as Record<string, unknown>)[field] === ref.value,
        ).slice(0, ref.limit).map(([path, row]) => ({ id: path.split("/").at(-1), data: () => row }));
        return { size: docs.length, docs };
      }
      return { exists: rows.has(ref.path), id: ref.id, data: () => rows.get(ref.path) };
    }),
    set: vi.fn((ref: { path: string }, data: object) => rows.set(ref.path, data)),
    delete: vi.fn((ref: { path: string }) => rows.delete(ref.path)),
    create: vi.fn((ref: { path: string }, data: object) => {
      if (rows.has(ref.path)) throw new Error("already exists");
      rows.set(ref.path, data);
    }),
    update: vi.fn((ref: { path: string }, data: object) => rows.set(ref.path, { ...rows.get(ref.path), ...data })),
  };
  mocks.getAdminDb.mockReturnValue({ collection, runTransaction: async (callback: (context: typeof tx) => unknown) => callback(tx) });
  const context = { params: Promise.resolve({ encounterId: record.id }) };
  const request = (viewer: string, input?: object, query = "versoes=4,5,5") => {
    mocks.verifyIdToken.mockResolvedValueOnce({ uid: viewer, admin: viewer === "global-admin" });
    return new Request("http://test.invalid/sensory?" + query, {
      headers: { authorization: "Bearer test", "content-type": "application/json" },
      ...(input === undefined ? {} : { method: "POST", body: JSON.stringify(input) }),
    });
  };
  const send = {
    kind: "communicate", actorId: "actor", targetId: "holder", powerId: "psy", expectedVersion: 4,
    accepts: true, sharedLanguage: true, channel: "clear", message: "na doca treze",
  };
  return { record, rows, tx, context, request, send };
}

afterEach(() => vi.clearAllMocks());

it("lets only the encounter GM execute and does not put recipients or text into the public patch", async () => {
  const { context, request, send, tx } = rig();
  expect((await POST(request("global-admin", send), context)).status).toBe(403);
  expect((await POST(request("actor", send), context)).status).toBe(403);
  expect(tx.create).not.toHaveBeenCalled();

  const posted = await POST(request("gm", send), context);
  expect(posted.status).toBe(200);
  expect(posted.headers.get("cache-control")).toBe("no-store");
  expect((await posted.json()).view.outcome).toEqual({ kind: "communication", text: "na doca treze" });
  expect(tx.create).toHaveBeenCalledOnce();
  expect(tx.create.mock.calls[0][0].path).toMatch(/^encounterSensoryReceipts\/[a-f0-9]{64}$/);
  const publicPatch = tx.update.mock.calls[0][1];
  expect(publicPatch).toMatchObject({ version: 5 });
  expect(JSON.stringify(publicPatch)).not.toMatch(/na doca treze|communication|targetOwnerId|recipient/);
  expect((await POST(request("gm", send), context)).status).toBe(409);
  expect(tx.create).toHaveBeenCalledOnce();
});

it("gives versioned views only to currently bound people without distinguishing a private miss", async () => {
  const { context, record, request, send, rows } = rig();
  expect((await POST(request("gm", send), context)).status).toBe(200);
  for (const viewer of ["actor", "holder", "gm"]) {
    const r = await GET(request(viewer), context);
    expect(r.headers.get("cache-control")).toBe("no-store");
    const views = (await r.json()).views;
    expect(views).toHaveLength(1);
    expect(views[0]).toMatchObject({ encounterVersion: 5, outcome: { text: send.message } });
  }
  for (const viewer of ["observer", "stranger", "global-admin"])
    expect(await (await GET(request(viewer), context)).json()).toEqual({ views: [] });

  rows.set("encounters/" + record.id, { ...record, version: 5, participantUserIds: ["actor", "observer"] });
  expect(await (await GET(request("holder"), context)).json()).toEqual({ views: [] });
});


it("exposes only bought source options, and only to the actual GM", async () => {
  const { context, tx, request } = rig();
  expect((await GET(request("global-admin", undefined, "ator=actor"), context)).status).toBe(403);
  expect((await GET(request("actor", undefined, "ator=actor"), context)).status).toBe(403);
  expect(tx.get.mock.calls.some(([ref]) => ref.path.includes("/characters/"))).toBe(false);
  const ok = await GET(request("gm", undefined, "ator=actor"), context);
  expect(ok.status).toBe(200);
  expect(await ok.json()).toEqual({ actorId: "actor", encounterVersion: 4,
    powers: [{ powerId: "psy", name: "Psi", effect: "comunicacao", rank: 1 },
      { powerId: "remote", name: "Sentido Remoto", effect: "sentido-remoto", rank: 1 },
      { powerId: "mind", name: "Leitura", effect: "leitura-mental", rank: 8 }] });
});


it("stores and ends a validated remote origin without exposing it in state, receipts or other players' views", async () => {
  const { context, request, rows, tx, record } = rig();
  const remote = { kind: "set-remote-origin", actorId: "actor", powerId: "remote", expectedVersion: 4,
    origin: { x: 58, y: 0 } };
  expect((await POST(request("actor", remote), context)).status).toBe(403);
  expect((await POST(request("gm", { ...remote, origin: { x: 61, y: 0 } }), context)).status).toBe(409);
  expect(tx.set).not.toHaveBeenCalled();
  const start = await POST(request("gm", remote), context);
  expect(start.status).toBe(200);
  expect((await start.json()).view.outcome).toEqual({ kind: "sustained-effect", status: "active" });
  const privateEntry = [...rows.entries()].find(([path]) => path.startsWith("encounterSensoryEffects/"));
  expect(privateEntry?.[0]).toMatch(/^encounterSensoryEffects\/[a-f0-9]{64}$/);
  expect(privateEntry?.[1]).toMatchObject({ ownerId: "actor", effect: { origin: { x: 58, y: 0 } } });
  expect(JSON.stringify(rows.get(`encounters/${record.id}`))).not.toContain('"origin"');
  expect((rows.get(`encounters/${record.id}`) as EncounterDocument).session?.participants.actor.conditions)
    .toMatchObject([{ conditionId: "vulneravel" }]);
  expect(await (await GET(request("holder"), context)).json()).toEqual({ views: [] });
  const end = await POST(request("gm", { kind: "end-sensory-power", actorId: "actor", powerId: "remote", expectedVersion: 5 }), context);
  expect(end.status).toBe(200);
  expect((await end.json()).view.outcome).toEqual({ kind: "sustained-effect", status: "ended" });
  expect(rows.has(privateEntry![0])).toBe(false);
  expect((rows.get(`encounters/${record.id}`) as EncounterDocument).session?.participants.actor.conditions).toEqual([]);
});


it("privately persists a Mind Reading contest using server rolls and the actual target binding", async () => {
  const { context, request, rows, record } = rig();
  mocks.randomInt.mockReturnValueOnce(6).mockReturnValueOnce(3);
  const response = await POST(request("gm", { kind: "read-mind", actorId: "actor", targetId: "holder",
    powerId: "mind", expectedVersion: 4, observedSenseId: "normal-sight", path: "clear",
  }), context);
  expect(response.status).toBe(200);
  expect((await response.json()).view.outcome).toEqual({ kind: "mind-reading", contact: "memory" });
  const privateRow = [...rows.entries()].find(([path]) => path.startsWith("encounterSensoryChallenges/"));
  expect(privateRow?.[1]).toMatchObject({ ownerId: "actor", targetOwnerId: "holder", challenge: { contact: "memory" } });
  for (const viewer of ["holder", "observer"]) expect(await (await GET(request(viewer), context)).json()).toEqual({ views: [] });
  expect(JSON.stringify(rows.get("encounters/" + record.id))).not.toContain('"contact"');
  expect(mocks.randomInt).toHaveBeenCalledTimes(2);
});

it("projects observation from the confirmed remote point without disclosing the subject ID", async () => {
  const { context, request } = rig();
  const origin = { kind: "set-remote-origin", actorId: "actor", powerId: "remote", expectedVersion: 4, origin: { x: 58, y: 0 } };
  expect((await POST(request("gm", origin), context)).status).toBe(200);
  const observe = { kind: "observe-sense", actorId: "actor", targetId: "holder", powerId: "remote", expectedVersion: 5,
    observedSenseId: "normal-sight", path: "clear" };
  expect((await POST(request("gm", { ...observe, observedSenseId: "normal-hearing" }), context)).status).toBe(409);
  const detected = await POST(request("gm", observe), context);
  expect(detected.status).toBe(200);
  expect((await detected.json()).view).toMatchObject({ targetId: "holder", outcome: { kind: "observation", result: "pinpointed" } });
  const actorView = await (await GET(request("actor", undefined, "versoes=6"), context)).json();
  expect(actorView.views).toEqual([{ encounterVersion: 6, actorId: "actor", outcome: { kind: "observation", result: "pinpointed" } }]);
  expect(await (await GET(request("holder", undefined, "versoes=6"), context)).json()).toEqual({ views: [] });
});
