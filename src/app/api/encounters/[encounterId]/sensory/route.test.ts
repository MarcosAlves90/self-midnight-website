import { afterEach, expect, it, vi } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

const mocks = vi.hoisted(() => ({ getAdminDb: vi.fn(), verifyIdToken: vi.fn() }));
vi.mock("@/lib/firebaseAdmin", () => mocks);
import { GET, POST } from "./route";

function rig() {
  const { actor, holder, encounter: state, session } = disarmFixture();
  actor.powers = [{ id: "psy", name: "Psi", rank: 1, modifiers: [], descriptors: [],
    effects: EFFECTS.filter(({ id }) => id === "comunicacao"),
    effectOptions: { comunicacao: { encounterSensoryScope: "mental" } } }];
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
  const collection = (prefix: string) => ({ doc: (id: string) => doc(prefix, id) });
  const tx = {
    get: vi.fn(async (ref: { path: string; id: string }) => ({
      exists: rows.has(ref.path), id: ref.id, data: () => rows.get(ref.path),
    })),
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
    powers: [{ powerId: "psy", name: "Psi", effect: "comunicacao", rank: 1 }] });
});
