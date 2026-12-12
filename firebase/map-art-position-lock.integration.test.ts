import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { doc, getDocFromServer, setDoc } from "firebase/firestore";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST } from "../src/app/api/encounters/[encounterId]/map-art/route";
import { POST as previewDrag } from "../src/app/api/encounters/[encounterId]/drag-preview/route";
import { POST as applyEvent } from "../src/app/api/encounters/[encounterId]/events/route";
import { watchMapArt } from "../src/lib/tabletop-map-art-client";
import type { MapArtTextManifest } from "../src/lib/tabletop-map-art";
import type { DragProjection } from "../src/lib/tabletop-drag";
import { applyEncounterEvent, createEncounterState } from "../src/modules/encounter-state";

const firebase = vi.hoisted(() => ({
  getAdminDb: vi.fn(),
  verifyIdToken: vi.fn(),
  client: { db: undefined as unknown },
}));
vi.mock("@/lib/firebaseAdmin", () => firebase);
vi.mock("../src/lib/firebase", () => firebase.client);

const integration = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

integration("hosted map art position locks", () => {
  const projectId = "demo-midnight-map-art-position-lock";
  const encounterId = "art-lock-" + randomUUID();
  const routeContext = { params: Promise.resolve({ encounterId }) };
  const artPath = `encounters/${encounterId}/mapArt`;
  let app: ReturnType<typeof initializeApp>;
  let environment: Awaited<ReturnType<typeof initializeTestEnvironment>>;

  beforeAll(async () => {
    if (!/^(localhost|127\.0\.0\.1):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? "")) {
      throw new Error("This fixture requires a loopback Firestore emulator");
    }
    app = initializeApp({ projectId }, encounterId);
    const db = getFirestore(app);
    firebase.getAdminDb.mockReturnValue(db);
    firebase.verifyIdToken.mockImplementation(async (token: string) => {
      if (token !== "keeper" && token !== "guest") throw new Error("Invalid fixture identity");
      return { uid: token, admin: token === "keeper" };
    });
    environment = await initializeTestEnvironment({
      projectId,
      firestore: { rules: readFileSync(new URL("./firestore.rules", import.meta.url), "utf8") },
    });
    const writer = db.batch();
    writer.set(db.doc(`encounters/${encounterId}`), {
      tabletop: true, status: "active", adminId: "keeper", participantUserIds: ["guest"],
    });
    writer.set(db.doc(artPath + "/image"), {
      images: [{ id: "paper-map", width: 100, height: 50, revision: 0, placement: { x: 2, y: 3, width: 4 } }],
    });
    writer.set(db.doc(artPath + "/drawing"), {
      strokes: [{ id: "pencil-line", points: [{ x: 0, y: 0 }, { x: 1, y: 1 }], revision: 0, placement: { x: 2, y: 3, width: 4 } }],
    });
    await writer.commit();
  }, 45000);
  afterAll(async () => {
    await environment?.cleanup();
    if (app) await deleteApp(app);
  });

  it("persists independent brush styles to a live and freshly loaded guest", async () => {
    const guest = environment.authenticatedContext("guest").firestore();
    firebase.client.db = guest;
    const seen = new Map<string, unknown>();
    type StrokeData = { strokes: { id: string; brush?: { color?: string; width: number } }[] };
    const stop = await watchMapArt<StrokeData>(encounterId, "drawing", (data) => {
      for (const stroke of data?.strokes ?? []) seen.set(stroke.id, stroke.brush);
    }, () => undefined);
    const red = { color: "#f87171", width: 12 };
    const blue = { color: "#60a5fa", width: 2 };
    const points = [{ x: 0, y: 0 }, { x: 2, y: 2 }];
    try {
      expect((await post("keeper", { type: "stroke", stroke: { id: "brush-red", points, brush: red } })).status).toBe(200);
      expect((await post("keeper", { type: "stroke", stroke: { id: "brush-blue", points, brush: blue } })).status).toBe(200);
      expect((await post("guest", { type: "stroke", stroke: { id: "denied-brush", points, brush: red } })).status).toBe(403);
      await vi.waitFor(() => {
        expect(seen.get("brush-red")).toEqual(red);
        expect(seen.get("brush-blue")).toEqual(blue);
      }, { timeout: 5000 });
      const fresh = environment.authenticatedContext("guest").firestore();
      const drawing = (await getDocFromServer(doc(fresh, artPath + "/drawing"))).data() as StrokeData;
      expect(drawing.strokes.filter(({ id }) => id.startsWith("brush-"))).toMatchObject([
        { id: "brush-red", brush: red }, { id: "brush-blue", brush: blue },
      ]);
      expect(drawing.strokes.find(({ id }) => id === "pencil-line")?.brush).toBeUndefined();
      expect(drawing.strokes.some(({ id }) => id === "denied-brush")).toBe(false);
    } finally { stop(); }
  }, 30000);

  async function post(uid: string, input: object) {
    const request = new Request(`http://localhost/api/encounters/${encounterId}/map-art`, {
      method: "POST",
      headers: { Authorization: "Bearer " + uid, "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    return POST(request, routeContext);
  }

  it("synchronizes text creation, edits, movement and removal only to admitted members", async () => {
    const guest = environment.authenticatedContext("guest").firestore();
    const outsider = environment.authenticatedContext("outsider").firestore();
    const textRef = doc(guest, artPath + "/text");
    firebase.client.db = guest;
    let current: MapArtTextManifest | undefined;
    const stop = await watchMapArt<MapArtTextManifest>(encounterId, "text", (data) => { current = data; }, () => undefined);
    const anchor = { x: -1.25, y: 3 };
    const initial = { type: "create-text", id: "hall", text: "Hall de entrada", anchor };
    const target = (revision: number) => ({ kind: "text", id: "hall", revision });
    const edit = { type: "edit-text", target: target(0), text: "Biblioteca" };
    const place = { type: "place-object", target: target(1), placement: { x: 7, y: -4, width: 4 } };
    try {
      expect((await post("keeper", initial)).status).toBe(200);
      await vi.waitFor(() => expect(current?.texts).toEqual([{ id: "hall", revision: 0, text: initial.text, anchor }]), { timeout: 6000 });
      expect((await post("guest", edit)).status).toBe(403);
      await expect(setDoc(textRef, { texts: [] })).rejects.toMatchObject({ code: "permission-denied" });
      await expect(getDocFromServer(doc(outsider, artPath + "/text"))).rejects.toMatchObject({ code: "permission-denied" });
      expect((await post("keeper", edit)).status).toBe(200);
      await vi.waitFor(() => expect(current?.texts[0]).toMatchObject({ revision: 1, text: edit.text, anchor }), { timeout: 6000 });
      expect((await post("keeper", edit)).status).toBe(409);
      expect((await post("keeper", place)).status).toBe(200);
      const moved = { id: "hall", revision: 2, text: edit.text, anchor: { x: 7, y: -4 } };
      await vi.waitFor(() => expect(current?.texts).toEqual([moved]), { timeout: 6000 });
      const reloaded = environment.authenticatedContext("guest").firestore();
      expect((await getDocFromServer(doc(reloaded, artPath + "/text"))).data()).toEqual({ texts: [moved] });
      expect((await post("keeper", { type: "delete-object", target: target(2) })).status).toBe(200);
      await vi.waitFor(() => expect(current?.texts).toEqual([]), { timeout: 6000 });
      expect((await getDocFromServer(doc(guest, artPath + "/drawing"))).data()?.strokes.some(({ id }: { id: string }) => id === "pencil-line")).toBe(true);
    } finally { stop(); }
  }, 30000);

  it("relays authorized token and art previews without writing canonical positions", async () => {
    const db = getFirestore(app);
    const table = db.doc("encounters/" + encounterId);
    const state = createEncounterState(encounterId);
    const initial = { x: 0, y: 5 };
    const participant = { id: "placed", label: "Fixture", position: initial };
    const visibleState = { ...state, initiativeOrder: ["placed", "locked"],
      participants: { placed: participant, hidden: { ...participant, id: "hidden" },
        locked: { ...participant, id: "locked", positionLocked: true } } };
    await table.update({ version: 1, state: visibleState });
    const guest = environment.authenticatedContext("guest").firestore();
    const outsider = environment.authenticatedContext("outsider").firestore();
    firebase.client.db = guest;
    let current: DragProjection | undefined;
    const stop = await watchMapArt<DragProjection>(encounterId, "drag", (data) => { current = data; }, () => undefined);
    const send = (uid: string, body: object) => previewDrag(new Request("http://localhost/drag-preview", {
      method: "POST", headers: { Authorization: "Bearer " + uid, "Content-Type": "application/json" }, body: JSON.stringify(body),
    }), routeContext);
    const start = { gesture: randomUUID(), sequence: 0, type: "move", position: { x: 5, y: 10 },
      target: { kind: "participant", id: "placed", revision: 1 } };
    try {
      expect((await send("guest", start)).status).toBe(403);
      for (const id of ["locked", "hidden", "absent"])
        expect((await send("keeper", { ...start, target: { ...start.target, id } })).status).toBe(409);
      for (const restriction of [{ standaloneAdventure: { paused: true } }, { interposeWindow: { pending: true } }]) {
        await table.update({ state: { ...visibleState, ...restriction } });
        expect((await send("keeper", start)).status).toBe(409);
      }
      await table.update({ state: visibleState });
      expect((await send("keeper", start)).status).toBe(200);
      await vi.waitFor(() => expect(current?.head).toMatchObject({ target: start.target, position: start.position }), { timeout: 6000 });
      expect(current?.head).not.toHaveProperty("owner");
      await expect(getDocFromServer(doc(outsider, artPath + "/drag"))).rejects.toMatchObject({ code: "permission-denied" });
      await expect(getDocFromServer(doc(guest, artPath + "/dragLease"))).rejects.toMatchObject({ code: "permission-denied" });
      await expect(setDoc(doc(guest, artPath + "/drag"), start)).rejects.toMatchObject({ code: "permission-denied" });
      expect((await send("keeper", { ...start, gesture: randomUUID() })).status).toBe(409);
      expect((await send("keeper", start)).status).toBe(409);
      const drop = { ...start, type: "drop", sequence: 2, position: { x: 10, y: 15 } };
      expect((await send("keeper", drop)).status).toBe(200);
      await vi.waitFor(() => expect(current?.head).toMatchObject({ sequence: 2, phase: "drop", position: drop.position }), { timeout: 6000 });
      expect((await send("keeper", { ...drop, type: "confirm", sequence: 3 })).status).toBe(409);
      await table.update({ version: 2 });
      expect((await send("keeper", { ...drop, type: "confirm", sequence: 3 })).status).toBe(409);
      expect((await send("keeper", { ...start, gesture: randomUUID(), target: { ...start.target, revision: 2 } })).status).toBe(409);
      expect((await table.get()).data()?.state.participants.placed.position).toEqual(initial);
      await table.update({ state: { ...visibleState, standaloneAdventure: { paused: true } } });
      expect((await send("keeper", { ...start, type: "cancel", sequence: 3 })).status).toBe(200);
      await vi.waitFor(() => expect(current).toMatchObject({ settling: [] }), { timeout: 6000 });
      await vi.waitFor(() => expect(current?.head).toBeUndefined(), { timeout: 6000 });
      expect((await send("keeper", { ...start, sequence: 4 })).status).toBe(409);

      await table.update({ version: 1, state: applyEncounterEvent(state, { type: "add-participant", participant: { ...participant, initiative: 0 } }).state,
        createdAt: new Date(0), updatedAt: new Date(0) });
      const successful = { ...drop, gesture: randomUUID(), sequence: 0 };
      expect((await send("keeper", successful)).status).toBe(200);
      const savedToken = await applyEvent(new Request("http://localhost/events", {
        method: "POST", headers: { Authorization: "Bearer keeper", "Content-Type": "application/json" },
        body: JSON.stringify({ event: { type: "set-position", participantId: "placed", position: drop.position, expectedVersion: 1 } }),
      }), routeContext);
      expect(savedToken.status, await savedToken.text()).toBe(200);
      const reloaded = environment.authenticatedContext("guest").firestore();
      const freshTable = (await getDocFromServer(doc(reloaded, "encounters/" + encounterId))).data();
      expect(freshTable?.version).toBe(2);
      expect(freshTable?.state.participants.placed.position).toEqual(drop.position);
      expect((await send("keeper", { ...successful, type: "confirm", sequence: 1 })).status).toBe(200);
      await vi.waitFor(() => expect(current?.settling).toMatchObject([{ gesture: successful.gesture, confirmedRevision: 2 }]), { timeout: 6000 });

      const artwork = { ...start, gesture: randomUUID(), target: { kind: "image", id: "paper-map", revision: 0 }, position: { x: -2, y: 3 } };
      expect((await send("keeper", artwork)).status).toBe(200);
      await vi.waitFor(() => expect(current?.head).toMatchObject({ target: artwork.target, position: artwork.position }), { timeout: 6000 });
      expect((await db.doc(artPath + "/image").get()).data()?.images[0].placement).toEqual({ x: 2, y: 3, width: 4 });
      expect((await send("keeper", { ...artwork, type: "drop", sequence: 1 })).status).toBe(200);
      expect((await post("keeper", { type: "place-object", target: artwork.target,
        placement: { ...artwork.position, width: 4 } })).status).toBe(200);
      const saved = db.doc(artPath + "/image");
      expect((await saved.get()).data()?.images[0]).toMatchObject({ revision: 1, placement: { ...artwork.position, width: 4 } });
      const nextDrag = { ...start, gesture: randomUUID(), target: { ...start.target, revision: 2 } };
      expect((await send("keeper", nextDrag)).status).toBe(200);
      expect((await send("keeper", { ...artwork, sequence: 3 })).status).toBe(409);
      expect((await send("keeper", { ...nextDrag, type: "cancel", sequence: 1 })).status).toBe(200);
      await vi.waitFor(() => {
        expect(current?.head).toBeUndefined();
        expect(current?.settling).toMatchObject([{ gesture: artwork.gesture }, { gesture: successful.gesture }]);
      }, { timeout: 6000 });
      // Restore the shared synthetic fixture for the artwork lock scenarios.
      await saved.set({ images: [{ id: "paper-map", width: 100, height: 50, revision: 0, placement: { x: 2, y: 3, width: 4 } }] });
    } finally { stop(); }
  }, 30000);

  it.each([
    { kind: "image", id: "paper-map", layer: "image", collection: "images" },
    { kind: "stroke", id: "pencil-line", layer: "drawing", collection: "strokes" },
  ] as const)("persists a $kind lock to a live member and a fresh member client", async ({ kind, id, layer, collection }) => {
    type ObjectData = { revision: number; positionLocked?: boolean; placement: { x: number; y: number; width: number } };
    type ArtData = Partial<Record<"images" | "strokes", ObjectData[]>>;
    const guest = environment.authenticatedContext("guest").firestore();
    firebase.client.db = guest;
    const snapshots = new Map<number, ObjectData>();
    const unsub = await watchMapArt<ArtData>(encounterId, layer, (data) => {
      const artObject = data?.[collection]?.[0];
      if (artObject) snapshots.set(artObject.revision, artObject);
    }, () => undefined);
    const lock = (uid: string, revision: number, locked: boolean) =>
      post(uid, { type: "set-object-position-lock", target: { kind, id, revision }, locked });
    const place = (revision: number, x: number, width: number) =>
      post("keeper", { type: "place-object", target: { kind, id, revision }, placement: { x, y: 3, width } });
    try {
      await vi.waitFor(() => expect(snapshots.get(0)).toMatchObject({ placement: { x: 2, y: 3, width: 4 } }), { timeout: 5000 });
      expect(snapshots.get(0)?.positionLocked).toBeUndefined();
      expect((await lock("guest", 0, true)).status).toBe(403);
      expect((await lock("keeper", 0, true)).status).toBe(200);
      await vi.waitFor(() => expect(snapshots.get(1)?.positionLocked).toBe(true), { timeout: 5000 });

      const reloaded = environment.authenticatedContext("guest").firestore();
      const read = async (): Promise<ObjectData | undefined> =>
        (await getDocFromServer(doc(reloaded, artPath + "/" + layer))).data()?.[collection]?.[0];
      expect(await read()).toMatchObject({ revision: 1, positionLocked: true, placement: { x: 2, y: 3, width: 4 } });
      expect((await lock("guest", 1, false)).status).toBe(403);
      expect((await place(0, 8, 4)).status).toBe(409);
      expect((await place(1, 8, 4)).status).toBe(409);
      expect(await read()).toMatchObject({ revision: 1, positionLocked: true, placement: { x: 2, y: 3, width: 4 } });

      expect((await place(1, 2, 5)).status).toBe(200);
      expect(await read()).toMatchObject({ revision: 2, positionLocked: true, placement: { x: 2, y: 3, width: 5 } });
      expect((await lock("keeper", 2, false)).status).toBe(200);
      await vi.waitFor(() => {
        expect(snapshots.has(3)).toBe(true);
        expect(snapshots.get(3)?.positionLocked).toBeUndefined();
      }, { timeout: 5000 });
      expect((await place(3, 8, 5)).status).toBe(200);
      expect(await read()).toMatchObject({ revision: 4, placement: { x: 8, y: 3, width: 5 } });
    } finally {
      unsub();
    }
  }, 30000);
});
