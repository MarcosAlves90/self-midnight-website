import { beforeEach, expect, it, vi } from "vitest";
import { GET, POST } from "./route";

const state = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
  role: "gm",
  writes: 0,
}));
vi.mock("../encounter-route-support", () => ({
  verifyRequest: async () => ({ uid: state.role, isAdministrator: state.role === "gm" }),
  EncounterRouteHttpError: class extends Error {
    constructor(public readonly status: number, message: string) { super(message); }
  },
}));
vi.mock("@/lib/account-erasure-write-guard", () => ({
  assertAccountNotUnderErasure: async () => undefined,
  AccountErasureWriteLocked: class extends Error {},
}));
vi.mock("@/lib/firebaseAdmin", () => {
  function doc(path: string) {
    return {
      path,
      get: async () => ({ data: () => state.docs.get(path) }),
      collection: (name: string) => ({ doc: (id: string) => doc(path + "/" + name + "/" + id) }),
    };
  }
  return { getAdminDb: () => ({
    collection: (name: string) => ({ doc: (id: string) => doc(name + "/" + id) }),
    runTransaction: async (callback: (transaction: unknown) => Promise<unknown>) => {
      const pending: (() => void)[] = [];
      const result = await callback({
        get: (ref: ReturnType<typeof doc>) => {
          if (pending.length) throw new Error("Reads must precede writes");
          return ref.get();
        },
        set: (ref: ReturnType<typeof doc>, value: Record<string, unknown>) => pending.push(() => state.docs.set(ref.path, value)),
        delete: (ref: ReturnType<typeof doc>) => pending.push(() => state.docs.delete(ref.path)),
      });
      pending.forEach((apply) => apply());
      state.writes += pending.length;
      return result;
    },
  }) };
});

const table = "encounters/qa";
const art = table + "/mapArt/";
const context = { params: Promise.resolve({ encounterId: "qa" }) };
const base = "http://localhost/api/encounters/qa/map-art";
function json(body: unknown) {
  return POST(new Request(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }), context);
}

beforeEach(() => {
  state.docs.clear();
  state.role = "gm";
  state.writes = 0;
  state.docs.set(table, { tabletop: true, status: "active", participantUserIds: ["guest"] });
  state.docs.set(art + "drawing", { strokes: [
    { id: "legacy-line", points: [{ x: 1, y: 2 }, { x: 1, y: 3 }] },
    { id: "untouched-line", points: [{ x: -2, y: -3 }, { x: -2, y: -2 }] },
  ] });
  state.docs.set(art + "image", { id: "legacy-image", width: 20, height: 10 });
  state.docs.set(art + "imageFile", { id: "legacy-image", bytes: Buffer.from("legacy") });
});

it("moves an individual legacy stroke and rejects stale moves/deletes without touching neighbors", async () => {
  const target = { kind: "stroke", id: "legacy-line", revision: 0 };
  const placement = { x: -10, y: 2, width: 0.5 };
  expect((await json({ type: "place-object", target, placement })).status).toBe(200);
  expect((await json({ type: "place-object", target, placement })).status).toBe(409);
  expect((await json({ type: "delete-object", target })).status).toBe(409);
  expect(state.writes).toBe(1);
  expect(state.docs.get(art + "drawing")?.strokes).toMatchObject([
    { id: "legacy-line", revision: 1, placement },
    { id: "untouched-line", points: [{ x: -2, y: -3 }, { x: -2, y: -2 }] },
  ]);
  expect((await json({ type: "delete-object", target: { ...target, revision: 1 } })).status).toBe(200);
  expect(state.docs.get(art + "drawing")?.strokes).toMatchObject([{ id: "untouched-line" }]);
});

it("keeps old private bytes accessible during migration and deletes only the selected image", async () => {
  const target = { kind: "image", id: "legacy-image", revision: 0 };
  expect((await json({ type: "place-object", target, placement: { x: 6, y: 2, width: 10 } })).status).toBe(200);
  const metadata = state.docs.get(art + "image")!;
  (metadata.images as unknown[]).push({ id: "new-image", width: 30, height: 20 });
  state.docs.set(art + "imageFile-new-image", { id: "new-image", bytes: Buffer.from("new") });
  expect(await (await GET(new Request(base + "?id=legacy-image"), context)).text()).toBe("legacy");
  expect((await json({ type: "delete-object", target: { ...target, revision: 1 } })).status).toBe(200);
  expect(await (await GET(new Request(base + "?id=new-image"), context)).text()).toBe("new");
  expect((await GET(new Request(base + "?id=legacy-image"), context)).status).toBe(404);
});

it("rejects edits by members or unrelated users and serves bytes to members only", async () => {
  state.role = "guest";
  const command = { type: "delete-object", target: { kind: "image", id: "legacy-image", revision: 0 } };
  expect((await json(command)).status).toBe(403);
  expect((await GET(new Request(base + "?id=legacy-image"), context)).status).toBe(200);
  state.role = "outsider";
  expect((await json(command)).status).toBe(403);
  expect((await GET(new Request(base + "?id=legacy-image"), context)).status).toBe(403);
  expect(state.writes).toBe(0);
});

it("creates independent text objects, edits without moving, moves without editing, and deletes only the chosen text", async () => {
  const id = "room-1";
  const anchor = { x: -2, y: 3 };
  const create = { type: "create-text", id, anchor, text: "Biblioteca" };
  const target = (revision: number) => ({ kind: "text", id, revision });
  const edit = { type: "edit-text", target: target(0), text: "Arquivo" };
  const place = { type: "place-object", target: target(1), placement: { x: -4, y: 5, width: 4 } };
  const second = { ...create, id: "room-2", text: "Entrada" };
  expect((await json(create)).status).toBe(200);
  expect((await json(create)).status).toBe(200);
  expect(state.writes).toBe(1);
  expect((await json(second)).status).toBe(200);
  state.role = "guest";
  for (const command of [create, edit, place, { type: "delete-object", target: target(0) }]) {
    expect((await json(command)).status).toBe(403);
  }
  expect(state.writes).toBe(2);
  state.role = "gm";
  expect((await json(edit)).status).toBe(200);
  expect(state.docs.get(art + "text")?.texts).toMatchObject([{ id, anchor, text: "Arquivo", revision: 1 }, { id: second.id }]);
  expect((await json(edit)).status).toBe(409);
  expect((await json(place)).status).toBe(200);
  expect(state.docs.get(art + "text")?.texts).toMatchObject([{ id, anchor: { x: -4, y: 5 }, text: "Arquivo", revision: 2 }, { id: second.id }]);
  expect((await json({ type: "delete-object", target: target(1) })).status).toBe(409);
  expect((await json({ type: "delete-object", target: target(2) })).status).toBe(200);
  expect(state.docs.get(art + "text")?.texts).toEqual([{ id: second.id, anchor, text: second.text, revision: 0 }]);
  expect(state.docs.get(art + "drawing")?.strokes).toHaveLength(2);
  expect(state.docs.get(art + "image")?.id).toBe("legacy-image");
});

it("checks a text object's lock and revision inside its edit transaction", async () => {
  const id = "lock-text";
  const target = (revision: number) => ({ kind: "text", id, revision });
  const lock = (revision: number, locked: boolean) =>
    json({ type: "set-object-position-lock", target: target(revision), locked });
  const edit = (revision: number) =>
    json({ type: "edit-text", target: target(revision), text: "Editado",
      style: { fontSize: 16, bold: true, italic: true, align: "center" } });
  expect((await json({ type: "create-text", id, anchor: {x: 1, y: 2}, text: "Nota" })).status).toBe(200);
  expect((await lock(0, true)).status).toBe(200);
  expect((await edit(0)).status).toBe(409);
  expect((await edit(1)).status).toBe(409);
  expect(state.writes).toBe(2);
  expect((await lock(1, false)).status).toBe(200);
  expect((await edit(2)).status).toBe(200);
  expect(state.docs.get(art + "text")?.texts).toMatchObject([{id,revision:3,text:"Editado",
    style:{fontSize:16,bold:true,italic:true,align:"center"}}]);
});

it.each([
  { kind: "stroke", id: "legacy-line", anchor: { x: 1, y: 2 }, width: 0.5 },
  { kind: "image", id: "legacy-image", anchor: { x: 0, y: 0 }, width: 10 },
] as const)("locks a placed $kind transactionally and permits resize at its original anchor", async ({ kind, id, anchor, width }) => {
  const target = { kind, id, revision: 0 };
  const lock = (revision: number, locked: boolean) =>
    json({ type: "set-object-position-lock", target: { ...target, revision }, locked });
  const place = (revision: number, x: number, y: number) =>
    json({ type: "place-object", target: { ...target, revision }, placement: { x, y, width } });

  state.role = "guest";
  expect((await lock(0, true)).status).toBe(403);
  expect(state.writes).toBe(0);
  state.role = "gm";
  expect((await lock(0, true)).status).toBe(200);
  expect((await lock(0, false)).status).toBe(409);
  expect((await lock(1, true)).status).toBe(200);
  expect((await place(1, anchor.x + 1, anchor.y)).status).toBe(409);
  expect((await place(1, anchor.x, anchor.y + 1)).status).toBe(409);
  expect(state.writes).toBe(1);

  expect((await place(1, anchor.x, anchor.y)).status).toBe(200);
  expect((await place(2, anchor.x + 1, anchor.y)).status).toBe(409);
  expect((await lock(2, false)).status).toBe(200);
  expect((await place(3, anchor.x + 1, anchor.y)).status).toBe(200);
  expect(state.writes).toBe(4);
});
