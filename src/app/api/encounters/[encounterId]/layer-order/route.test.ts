import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";

const doubles = vi.hoisted(() => ({
  firestore: vi.fn(), currentAuthority: vi.fn(), privateRole: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => ({ getAdminDb: doubles.firestore }));
vi.mock("@/lib/tabletop-account-access", () => ({ assertEligibleTabletopAccount: doubles.currentAuthority }));
vi.mock("../../private-table-access", () => ({ readPrivateTableAccess: doubles.privateRole }));
vi.mock("../encounter-route-support", async (importOriginal) => {
  const original = await importOriginal<typeof import("../encounter-route-support")>();
  return { ...original, verifyRequest: async (request: Request) => {
    const uid = request.headers.get("Authorization");
    return uid ? { uid, isAdministrator: uid === "admin" || uid === "other-admin" } : null;
  } };
});

const ctx = { params: Promise.resolve({ encounterId: "board" }) };
const image = { kind: "image", id: "image" };
const stroke = { kind: "stroke", id: "stroke" };
const participant = { kind: "participant", id: "hero" };
let store: Record<string, Record<string, unknown>>;

function request(actor: string, mutation?: unknown) {
  return new Request("http://localhost/api/encounters/board/layer-order", {
    headers: { Authorization: actor, "Content-Type": "application/json" },
    ...(mutation ? { method: "POST", body: JSON.stringify(mutation) } : {}),
  });
}

beforeEach(() => {
  doubles.currentAuthority.mockReset().mockResolvedValue({ administrator: true });
  doubles.privateRole.mockReset().mockResolvedValue(null);
  store = {
    board: { version: 6, tabletop: true, status: "active", adminId: "admin", participantUserIds: ["player"],
      state: { initiativeOrder: ["hero"], participants: { hero: { id: "hero", position: { x: 7, y: 8 }, positionLocked: true } } } },
    image: { images: [{ id: "image", width: 33, height: 10 }] },
    drawing: { strokes: [{ id: "stroke" }] },
    layers: { order: [{ kind: "marker", id: "absent-from-eligible-state" }, image, image] },
  };
  const read = (id: string) => ({ data: () => store[id] });
  const wrap = (id: string) => ({ id, collection: () => ({ doc: wrap }) });
  doubles.firestore.mockReturnValue({
    collection: () => ({ doc: wrap }),
    runTransaction: async (fn: (t: unknown) => Promise<unknown>) => fn({
      get: async (r: { id: string }) => read(r.id),
      getAll: async (...rs: { id: string }[]) => rs.map(({ id }) => read(id)),
      set: (r: { id: string }, data: Record<string, unknown>) => { store[r.id] = data; },
      update: (r: { id: string }, data: Record<string, unknown>) => { store[r.id] = { ...store[r.id], ...data }; },
    }),
  });
});

describe("tabletop layer order API", () => {
  it("projects current eligible references only; second client and reload receive the same committed order", async () => {
    const first = await GET(request("admin"), ctx);
    expect(first.status).toBe(200);
    const before = await first.json();
    expect(before.order).toEqual([image, stroke, participant]);
    expect((await (await GET(request("player"), ctx)).json()).expected).toBeUndefined();
    const initialScene = store.board.state;
    const commit = await POST(request("admin", { target: image, command: "to-front", expected: before.expected }), ctx);
    expect(commit.status).toBe(200);
    expect((await commit.json()).order).toEqual([stroke, participant, image]);
    expect(store.board.state).toBe(initialScene);
    expect(store.board.version).toBe(7);
    for (const viewer of ["admin", "player", "player"]) {
      const snapshot = await (await GET(request(viewer), ctx)).json();
      expect(snapshot.order).toEqual([stroke, participant, image]);
      expect(snapshot.expected !== undefined).toBe(viewer === "admin");
    }
    expect(await (await POST(request("admin", { target: participant, command: "to-back", expected: before.expected }), ctx)).status).toBe(409);
    expect(store.board.version).toBe(7);
  });

  it("does not reorder against changed art membership even if the encounter version did not advance", async () => {
    const { expected } = await (await GET(request("admin"), ctx)).json();
    store.drawing = { strokes: [] };
    const result = await POST(request("admin", { target: image, command: "to-front", expected }), ctx);
    expect(result.status).toBe(409);
    expect(store.board.version).toBe(6);
  });

  it("honors access and active account state without sharing private stored ordering", async () => {
    const { expected } = await (await GET(request("admin"), ctx)).json();
    const change = { target: image, command: "to-front", expected };
    expect((await GET(request("someone"), ctx)).status).toBe(404);
    expect((await POST(request("player", change), ctx)).status).toBe(404);
    doubles.currentAuthority.mockResolvedValue({ administrator: false });
    expect((await POST(request("admin", change), ctx)).status).toBe(404);
    doubles.privateRole.mockResolvedValue("unavailable");
    expect((await GET(request("other-admin"), ctx)).status).toBe(404);
    doubles.privateRole.mockResolvedValue("player");
    expect((await GET(request("other-admin"), ctx)).status).toBe(404);
    const invited = await (await GET(request("player"), ctx)).json();
    expect(invited.order).toEqual([image, stroke, participant]);
    expect(invited.expected).toBeUndefined();
    expect(store.board.version).toBe(6);
  });
});
