import admin from "firebase-admin";
import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, inMemoryPersistence, setPersistence, signInWithEmailAndPassword } from "firebase/auth";
import { connectFirestoreEmulator, doc, getDocFromServer, getFirestore, onSnapshot, type Firestore } from "firebase/firestore";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { getAdminAuth, getAdminDb } from "@/lib/firebaseAdmin";
import { updateDragProjection, type DragProjection } from "@/lib/tabletop-drag";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { createEncounterDocument } from "@/services/repository/encounter-repo";
import { POST as preview } from "./[encounterId]/drag-preview/route";
import { POST as event } from "./[encounterId]/events/route";
import { POST as mapArt } from "./[encounterId]/map-art/route";
import { POST as tabletop } from "./[encounterId]/tabletop/route";

const projectId = "demo-midnight-browser-549";
const authHost = "127.0.0.1:19949";
const databaseHost = "127.0.0.1:18949";
const run = randomUUID();
const tableId = "synthetic-browser-table-" + run;
const password = "synthetic-browser-549";
const gm = "fictional-gm-" + run;
const player = "fictional-player-" + run;
const outsider = "fictional-outsider-" + run;
const lead = "fictional-token";
const tablePath = "encounters/" + tableId;
const initial = { x: 0, y: 0 };
const destination = { x: 5, y: 0 };
const safe = () => process.env.FIREBASE_PROJECT_ID === projectId &&
  process.env.FIREBASE_AUTH_EMULATOR_HOST === authHost && process.env.FIRESTORE_EMULATOR_HOST === databaseHost;
const apps: FirebaseApp[] = [];
let server: admin.app.App | undefined;

async function signIn(uid: string, label = uid) {
  const app = initializeApp({ apiKey: "fixture", projectId }, label);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://" + authHost, { disableWarnings: true });
  await setPersistence(auth, inMemoryPersistence);
  const { user } = await signInWithEmailAndPassword(auth, uid + "@fixture.invalid", password);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, "127.0.0.1", 18949);
  return { db, token: await user.getIdToken() };
}
type Route = (request: Request, context: { params: Promise<{ encounterId: string }> }) => Promise<Response>;

function send(handler: Route, token: string, payload: object) {
  return handler(new Request("http://localhost/fixture", {
    method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }), { params: Promise.resolve({ encounterId: tableId }) });
}
async function expectStatus(response: Response, expected: number) {
  expect(response.status, await response.clone().text()).toBe(expected);
}

describe.skipIf(process.env.MIDNIGHT_BROWSER_EMULATOR !== "1")("mixed-canvas backend with isolated Auth and Firestore", () => {
  beforeAll(async () => {
    if (!safe()) throw new Error("Run only against the dedicated loopback demo project.");
    server = admin.initializeApp({ projectId });
    const auth = getAdminAuth();
    const db = getAdminDb();
    db.settings({ ignoreUndefinedProperties: true });
    for (const uid of [gm, player, outsider]) {
      await auth.createUser({ uid, email: uid + "@fixture.invalid", password });
      if (uid === gm) await auth.setCustomUserClaims(uid, { admin: true });
      await db.doc("users/" + uid).set({ displayName: uid });
    }
    const table = createEncounterDocument({ title: "Local synthetic board", tabletop: true, participants: [
      { participantId: lead, characterId: "fictional-sheet", userId: gm, label: "Lead", initiative: 10 },
      { participantId: "fictional-peer", characterId: "fictional-peer-sheet", userId: player, label: "Peer", initiative: 5 },
    ] }, tableId, gm);
    const state = applyEncounterEvent(table.state, { type: "set-position", participantId: lead, position: initial }).state;
    await db.doc(tablePath).set({ ...table, state });
  }, 30_000);

  afterAll(async () => {
    await Promise.all(apps.map((app) => deleteApp(app)));
    await server?.delete();
  });

  it("streams distinct live accounts, denies unauthorized access, and reloads after a delayed projection", async () => {
    const [host, member, denied] = await Promise.all([signIn(gm), signIn(player), signIn(outsider)]);
    const errors: unknown[] = [];
    const board = new Map<Firestore, { version: number; position: unknown }>();
    const drags = new Map<Firestore, DragProjection>();
    const stops = [host, member].flatMap(({ db }) => [
      onSnapshot(doc(db, tablePath), { includeMetadataChanges: true }, (snapshot) => {
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
        const data = snapshot.data();
        board.set(db, { version: data?.version, position: data?.state.participants[lead].position });
      }, (error) => errors.push(error)),
      onSnapshot(doc(db, tablePath, "mapArt", "drag"), { includeMetadataChanges: true }, (snapshot) => {
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
        const data = snapshot.data();
        if (data) drags.set(db, data as DragProjection);
      }, (error) => errors.push(error)),
    ]);
    const both = (test: (db: Firestore) => void) => vi.waitFor(() => {
      expect(errors).toEqual([]);
      for (const { db } of [host, member]) test(db);
    }, { timeout: 8_000 });
    try {
      await both((db) => expect(board.get(db)).toEqual({ version: 1, position: initial }));
      await expect(getDocFromServer(doc(denied.db, tablePath))).rejects.toMatchObject({ code: "permission-denied" });
      const message = { type: "move", gesture: randomUUID(), sequence: 0,
        target: { kind: "participant", id: lead, revision: 1 }, position: destination };
      await expectStatus(await send(preview, member.token, message), 403);
      await expectStatus(await send(preview, host.token, message), 200);
      await both((db) => expect(drags.get(db)?.head).toMatchObject({ phase: "move", position: destination }));
      await expect(getDocFromServer(doc(denied.db, tablePath, "mapArt", "drag"))).rejects.toMatchObject({ code: "permission-denied" });

      await expectStatus(await send(preview, host.token, { ...message, type: "drop", sequence: 1 }), 200);
      await both((db) => {
        expect(drags.get(db)?.head).toMatchObject({ phase: "drop", position: destination });
        expect(board.get(db)).toEqual({ version: 1, position: initial });
      });
      const lateDrop = drags.get(member.db)!;
      const move = { type: "set-position", expectedVersion: 1, participantId: lead, position: destination };
      await expectStatus(await send(event, host.token, { event: move }), 200);
      await expectStatus(await send(event, host.token, { event: move }), 409);
      await expectStatus(await send(preview, host.token, { ...message, type: "confirm", sequence: 2 }), 200);
      await both((db) => {
        expect(board.get(db)).toEqual({ version: 2, position: destination });
        expect(drags.get(db)?.settling[0]).toMatchObject({ confirmedRevision: 2, position: destination });
      });
      // Firestore delivery is not forced out of order. Replay its captured older
      // document after confirmation to cover ordering across consumer queues.
      const confirmed = drags.get(member.db)!;
      const replay = updateDragProjection(confirmed, lateDrop, Date.now());
      expect(replay.version).toBe(confirmed.version);
      expect(replay.head).toBeUndefined();

      const fresh = await signIn(player, "fresh-member");
      const row = await getDocFromServer(doc(fresh.db, tablePath));
      expect(row.data()).toMatchObject({ version: 2, state: { participants: { [lead]: { position: destination } } } });
    } finally { stops.forEach((stop) => stop()); }
  }, 30_000);

  it("persists one artwork placement and confirms its independent revision for both live accounts", async () => {
    const [host, member] = await Promise.all([signIn(gm, "art-host"), signIn(player, "art-member")]);
    const mark = { id: "fictional-caption", text: "Fictional map label", anchor: initial, revision: 0 };
    const artPath = tablePath + "/mapArt/text";
    await getAdminDb().doc(artPath).set({ texts: [mark] });
    const observed = new Map<Firestore, unknown>();
    const errors: unknown[] = [];
    const stops = [host, member].map(({ db }) =>
      onSnapshot(doc(db, artPath), { includeMetadataChanges: true }, (snapshot) => {
        if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) observed.set(db, snapshot.data());
      }, (error) => errors.push(error)));
    const bothSee = (expected: typeof mark) => vi.waitFor(() => {
      expect(errors).toEqual([]);
      for (const { db } of [host, member]) expect(observed.get(db)).toEqual({ texts: [expected] });
    }, { timeout: 8_000 });
    try {
      await bothSee(mark);
      const drag = { gesture: randomUUID(), sequence: 0, type: "move", position: destination,
        target: { kind: "text", id: mark.id, revision: 0 } };
      await expectStatus(await send(preview, host.token, drag), 200);
      await expectStatus(await send(preview, host.token, { ...drag, type: "drop", sequence: 1 }), 200);
      await bothSee(mark);
      const placement = { type: "place-object", target: drag.target, placement: { ...destination, width: 4 } };
      await expectStatus(await send(mapArt, member.token, placement), 403);
      await expectStatus(await send(mapArt, host.token, placement), 200);
      await expectStatus(await send(mapArt, host.token, placement), 409);
      await expectStatus(await send(preview, host.token, { ...drag, type: "confirm", sequence: 2 }), 200);
      const saved = { ...mark, anchor: destination, revision: 1 };
      await bothSee(saved);
      for (const { db } of [host, member]) {
        const projection = await getDocFromServer(doc(db, tablePath, "mapArt", "drag"));
        expect(projection.data()?.settling).toEqual(expect.arrayContaining([
          expect.objectContaining({ gesture: drag.gesture, confirmedRevision: 1, position: destination }),
        ]));
      }
      const fresh = await signIn(player, "fresh-art-member");
      expect((await getDocFromServer(doc(fresh.db, artPath))).data()).toEqual({ texts: [saved] });
    } finally { stops.forEach((stop) => stop()); }
  }, 30_000);

  it("synchronizes inline text creation and editing to a second authenticated viewer and on reload", async () => {
    const [host, member] = await Promise.all([signIn(gm, "text-host"), signIn(player, "text-member")]);
    const artPath = tablePath + "/mapArt/text";
    await getAdminDb().doc(artPath).set({ texts: [] });
    const observed = new Map<Firestore, unknown>();
    const errors: unknown[] = [];
    const stops = [host, member].map(({ db }) =>
      onSnapshot(doc(db, artPath), { includeMetadataChanges: true }, (snapshot) => {
        if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) observed.set(db, snapshot.data());
      }, (error) => errors.push(error)));
    const bothSee = (expected: object[]) => vi.waitFor(() => {
      expect(errors).toEqual([]);
      for (const { db } of [host, member]) expect(observed.get(db)).toEqual({ texts: expected });
    }, { timeout: 8_000 });
    const id = "inline-note";
    const anchor = { x: 1.25, y: -2.75 };
    const create = { type: "create-text", id, anchor, text: "Fictional first line\nFictional next line", style: { fontSize: 18, color: "#86efac" } };
    const edit = { type: "edit-text", target: { id, kind: "text", revision: 0 }, text: "Revised fictional text", style: { fontSize: 24 } };
    try {
      await bothSee([]);
      await expectStatus(await send(mapArt, host.token, { ...create, text: " " }), 400);
      await expectStatus(await send(mapArt, member.token, create), 403);
      await expectStatus(await send(mapArt, host.token, create), 200);
      const created = { id, anchor, text: create.text, revision: 0, style: create.style };
      await bothSee([created]);
      await expectStatus(await send(mapArt, host.token, create), 200); // Same creation identity is idempotent.
      await bothSee([created]);
      await expectStatus(await send(mapArt, member.token, edit), 403);
      await expectStatus(await send(mapArt, host.token, edit), 200);
      await expectStatus(await send(mapArt, host.token, edit), 409);
      const updated = { id, anchor, text: edit.text, revision: 1, style: edit.style };
      await bothSee([updated]);
      const fresh = await signIn(player, "fresh-text-member");
      expect((await getDocFromServer(doc(fresh.db, artPath))).data()).toEqual({ texts: [updated] });
    } finally { stops.forEach((stop) => stop()); }
  }, 30_000);

  it("streams one atomic sticky note creation and locked style edit to authorized actors", async () => {
    const [host, member] = await Promise.all([signIn(gm, "sticky-host"), signIn(player, "sticky-member")]);
    const read = (db: Firestore) => getDocFromServer(doc(db, tablePath));
    const original = await read(host.db);
    const version = Number(original.data()?.version);
    const observed = new Map<Firestore, { version: number; markers: unknown }>();
    const errors: unknown[] = [];
    const stops = [host, member].map(({ db }) => onSnapshot(doc(db, tablePath), (snapshot) => {
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
      const value = snapshot.data();
      observed.set(db, { version: value?.version, markers: value?.state.tabletopAssets?.markers });
    }, (error) => errors.push(error)));
    const bothSee = (v: number, marker: object) => vi.waitFor(() => {
      expect(errors).toEqual([]);
      for (const { db } of [host, member]) {
        expect(observed.get(db)).toEqual({ version: v, markers: [marker] });
      }
    }, { timeout: 8_000 });
    const create = { type: "place-scene-note", expectedVersion: version, color: "blue",
      position: { x: 10, y: -15 }, text: "Fictional sticky\nSecond line", style: { size: 3.5, fontSize: 20 } };
    try {
      await expectStatus(await send(tabletop, member.token, create), 403);
      await expectStatus(await send(tabletop, host.token, { ...create, text: "   " }), 400);
      await expectStatus(await send(tabletop, host.token, create), 200);
      const markerId = (await read(host.db)).data()?.state.tabletopAssets.markers[0].id as string;
      const marker = { id: markerId, kind: "note", color: create.color, position: create.position, text: create.text, style: create.style };
      await bothSee(version + 1, marker);
      const lock = { type: "set-scene-marker-position-lock", markerId, locked: true, expectedVersion: version + 1 };
      await expectStatus(await send(tabletop, host.token, lock), 200);
      const edit = { type: "edit-scene-note", markerId, text: "Edited sticky", color: "pink",
        style: { size: 4, fontSize: 16 }, expectedVersion: version + 2 };
      await expectStatus(await send(tabletop, host.token, { ...edit, expectedVersion: version + 1 }), 409);
      await expectStatus(await send(tabletop, member.token, edit), 403);
      await expectStatus(await send(tabletop, host.token, edit), 200);
      const final = { ...marker, positionLocked: true, text: edit.text, color: edit.color, style: edit.style };
      await bothSee(version + 3, final);
      const fresh = await signIn(player, "fresh-sticky-member");
      expect((await read(fresh.db)).data()?.state.tabletopAssets.markers).toEqual([final]);
    } finally { stops.forEach((stop) => stop()); }
  }, 30_000);

  it("resizes a vertical stroke below its legacy synthetic width and preserves the raw ink data", async () => {
    const [host, member] = await Promise.all([signIn(gm, "stroke-host"), signIn(player, "stroke-member")]);
    const path = tablePath + "/mapArt/drawing";
    const stroke = { id: "tiny-vertical", brush: { color: "#f87171", width: 12 },
      points: [{ x: -0.5, y: -1.5 }, { x: -0.5, y: 1.5 }], revision: 0 };
    await getAdminDb().doc(path).set({ strokes: [stroke] });
    const observed = new Map<Firestore, unknown>();
    const errors: unknown[] = [];
    const stops = [host, member].map(({ db }) => onSnapshot(doc(db, path), (snapshot) => {
      if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) observed.set(db, snapshot.data());
    }, (error) => errors.push(error)));
    const both = (value: object) => vi.waitFor(() => {
      expect(errors).toEqual([]);
      for (const { db } of [host, member]) expect(observed.get(db)).toEqual({ strokes: [value] });
    }, { timeout: 8_000 });
    const placement = { x: -0.5, y: -1.5, width: 0.125 };
    const resize = { type: "place-object", target: { kind: "stroke", id: stroke.id, revision: 0 }, placement };
    try {
      await both(stroke);
      await expectStatus(await send(mapArt, member.token, resize), 403);
      await expectStatus(await send(mapArt, host.token, { ...resize, placement: { ...placement, width: 0.001 } }), 400);
      await expectStatus(await send(mapArt, host.token, resize), 200);
      await expectStatus(await send(mapArt, host.token, resize), 409);
      const saved = { ...stroke, placement, revision: 1 };
      await both(saved);
      const fresh = await signIn(player, "fresh-stroke-member");
      expect((await getDocFromServer(doc(fresh.db, path))).data()).toEqual({ strokes: [saved] });
    } finally { stops.forEach((stop) => stop()); }
  }, 30_000);
});
