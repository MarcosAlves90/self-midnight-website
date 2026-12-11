import { beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { artImages, maxMapImageBytes, maxMapImages, type MapArtImageManifest } from "@/lib/tabletop-map-art";
import { GET, POST } from "./route";

const state = vi.hoisted(() => ({
  documents: new Map<string, Record<string, unknown>>(),
  actor: { uid: "gm", isAdministrator: true } as { uid: string; isAdministrator: boolean } | null,
}));
vi.mock("../encounter-route-support", async (importOriginal) => ({
  ...await importOriginal<Record<string, unknown>>(),
  verifyRequest: async () => state.actor,
}));
vi.mock("@/lib/tabletop-account-access", () => ({
  assertEligibleTabletopAccount: async (_db: unknown, _transaction: unknown, uid: string) => ({
    userId: uid, administrator: uid !== "guest",
  }),
}));
vi.mock("@/lib/account-erasure-write-guard", () => ({
  assertAccountNotUnderErasure: async () => undefined,
  AccountErasureWriteLocked: class extends Error {},
}));
vi.mock("@/lib/firebaseAdmin", () => {
  const snap = (path: string) => ({ data: () => state.documents.get(path) });
  const collection = (path: string) => ({ doc: (id: string) => ref(path + "/" + id) });
  const ref = (path: string) => ({ path, get: async () => snap(path), collection: (name: string) => collection(path + "/" + name) });
  return { getAdminDb: () => ({
    collection,
    runTransaction: async (apply: (api: unknown) => unknown) => apply({
      get: async (entry: { path: string }) => snap(entry.path),
      set: (entry: { path: string }, value: Record<string, unknown>) => state.documents.set(entry.path, value),
      delete: (entry: { path: string }) => state.documents.delete(entry.path),
    }),
  }) };
});
const params = { params: Promise.resolve({ encounterId: "t1" }) };
const url = "https://example.test/api/encounters/t1/map-art";
const root = "encounters/t1";
const art = root + "/mapArt/";
const command = (body: unknown) => POST(new Request(url, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
}), params);

beforeEach(() => {
  state.documents.clear();
  state.documents.set(root, { tabletop: true, status: "active", participantUserIds: ["guest"] });
  state.actor = { uid: "gm", isAdministrator: true };
});

describe("map art authorization and transitions", () => {
  it("does not write while signed out or as a participant", async () => {
    const payload = { type: "pointer", point: { x: 0, y: 0 } };
    state.actor = null;
    expect((await command(payload)).status).toBe(401);
    state.actor = { uid: "guest", isAdministrator: false };
    expect((await command(payload)).status).toBe(403);
    expect(state.documents.has(art + "pointer")).toBe(false);
  });

  it("keeps an invited player and owner eligible but excludes another admin from private artwork", async () => {
    state.documents.set(root, {
      tabletop: true, status: "active", adminId: "gm", hiddenFromOtherAdmins: true,
      participantUserIds: ["guest", "legacy-admin"],
    });
    const id = "snapshot";
    state.documents.set(art + "image", { id, width: 8, height: 6 });
    state.documents.set(art + "imageFile", { id, bytes: Buffer.from([1, 2, 3]) });
    const image = () => GET(new Request(url + "?id=" + id), params);

    state.actor = { uid: "legacy-admin", isAdministrator: true };
    expect((await image()).status).toBe(404);
    expect((await command({ type: "clear-drawing" })).status).toBe(404);

    state.actor = { uid: "guest", isAdministrator: false };
    expect((await image()).status).toBe(200);
    expect((await command({ type: "clear-drawing" })).status).toBe(403);

    state.actor = { uid: "gm", isAdministrator: true };
    expect((await image()).status).toBe(200);
    expect((await command({ type: "clear-drawing" })).status).toBe(200);
  });
  it("rate limits pointer writes and never changes the encounter", async () => {
    expect((await command({ type: "pointer", point: { x: 0, y: 1 } })).status).toBe(200);
    const marker = state.documents.get(art + "pointer");
    expect(marker).toMatchObject({ x: 0, y: 1 });
    expect((await command({ type: "pointer", point: { x: 8, y: 8 } })).status).toBe(200);
    expect(state.documents.get(art + "pointer")).toBe(marker);
    expect(state.documents.get(root)).toEqual({ tabletop: true, status: "active", participantUserIds: ["guest"] });
  });

  it("deduplicates retried strokes and clears only the drawing layer", async () => {
    const stroke = { id: "one", points: [{ x: 0, y: 0 }, { x: 1, y: 2 }] };
    const body = { type: "stroke", stroke };
    expect((await command(body)).status).toBe(200);
    expect((await command(body)).status).toBe(200);
    expect(state.documents.get(art + "drawing")).toEqual({ strokes: [stroke] });
    await command({ type: "pointer", point: { x: 2, y: 2 } });
    expect((await command({ type: "clear-drawing" })).status).toBe(200);
    expect(state.documents.has(art + "drawing")).toBe(false);
    expect(state.documents.has(art + "pointer")).toBe(true);
  });

  it("keeps stroke brush style per record and rejects invalid or unauthorized writes", async () => {
    const points = [{ x: 0, y: 0 }, { x: 1, y: 2 }];
    const legacy = { id: "old", points };
    const red = { id: "red", points, brush: { color: "#f87171", width: 12 } };
    const blue = { id: "blue", points, brush: { color: "#60a5fa", width: 2 } };
    const draw = (stroke: unknown) => command({ type: "stroke", stroke });
    expect((await draw(legacy)).status).toBe(200);
    expect((await draw(red)).status).toBe(200);
    expect((await draw(blue)).status).toBe(200);
    expect((await draw({ ...red, brush: { color: "#60a5fa", width: 8 } })).status).toBe(200);
    expect((await draw({ ...blue, id: "invalid", brush: { color: "invalid", width: 100 } })).status).toBe(400);
    state.actor = { uid: "guest", isAdministrator: false };
    expect((await draw({ ...blue, id: "unauthorized" })).status).toBe(403);
    expect(state.documents.get(art + "drawing")).toEqual({ strokes: [legacy, red, blue] });
  });

  it("normalizes actual images and limits viewing to the current table", async () => {
    const file = await sharp({ create: { width: 8, height: 6, channels: 3, background: "#785435" } }).png().toBuffer();
    const upload = (bytes: Uint8Array<ArrayBuffer>) => POST(new Request(url, {
      method: "POST", headers: { "Content-Type": "image/png" }, body: bytes,
    }), params);
    expect((await upload(new Uint8Array(file))).status).toBe(200);
    const [image] = artImages(state.documents.get(art + "image") as MapArtImageManifest);
    const target = url + "?id=" + image.id;
    state.actor = { uid: "unlisted", isAdministrator: false };
    expect((await GET(new Request(target), params)).status).toBe(403);
    state.actor = { uid: "guest", isAdministrator: false };
    const response = await GET(new Request(target), params);
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const stored = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
    expect(stored).toMatchObject({ width: 8, height: 6, format: "webp" });
    state.actor = { uid: "gm", isAdministrator: true };
    expect((await upload(new Uint8Array(maxMapImageBytes + 1))).status).toBe(413);
    expect((await upload(new Uint8Array([1, 2, 3]))).status).toBe(400);
    expect((await command({ type: "remove-image" })).status).toBe(200);
    expect((await GET(new Request(target), params)).status).toBe(200);
    for (let i = 1; i < maxMapImages; i += 1) {
      expect((await upload(new Uint8Array(file))).status).toBe(200);
    }
    expect((await upload(new Uint8Array(file))).status).toBe(409);
    expect((await command({ type: "delete-object", target: { kind: "image", id: image.id, revision: 0 } })).status).toBe(200);
    expect((await GET(new Request(target), params)).status).toBe(404);
    expect(artImages(state.documents.get(art + "image") as MapArtImageManifest)).toHaveLength(maxMapImages - 1);
  });
});
