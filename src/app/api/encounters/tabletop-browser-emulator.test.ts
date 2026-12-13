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
import { GET as preferences, PATCH as updatePreferences } from "../account/tabletop-preferences/route";
import { POST as preview } from "./[encounterId]/drag-preview/route";
import { POST as event } from "./[encounterId]/events/route";
import { POST as mapArt } from "./[encounterId]/map-art/route";
import { GET as layers, POST as reorderLayer } from "./[encounterId]/layer-order/route";
import { POST as tabletop } from "./[encounterId]/tabletop/route";

const projectId = "demo-midnight-browser-549";
const authHost = "127.0.0.1:19949";
const databaseHost = "127.0.0.1:18949";
const run = randomUUID();
const tableId = "synthetic-browser-table-" + run;
const password = "synthetic-browser-549";
const gm = "fictional-gm-" + run;
const player = "fictional-player-" + run;
const secondGm = "fictional-second-gm-" + run;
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

function send(handler: Route, token: string, payload: object, id = tableId) {
  return handler(new Request("http://localhost/fixture", {
    method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }), { params: Promise.resolve({ encounterId: id }) });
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
    for (const uid of [gm, secondGm, player, outsider]) {
      await auth.createUser({ uid, email: uid + "@fixture.invalid", password });
      if (uid === gm || uid === secondGm) await auth.setCustomUserClaims(uid, { admin: true });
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
    const create = { type: "create-text", id, anchor, presentation: "plain", issuedAt: Date.now(), text: "Fictional first line\nFictional next line", style: { fontSize: 18, color: "#86efac" } };
    const edit = { type: "edit-text", target: { id, kind: "text", revision: 0 }, text: "Revised fictional text", style: { fontSize: 24 } };
    try {
      await bothSee([]);
      await expectStatus(await send(mapArt, host.token, { ...create, text: " " }), 400);
      await expectStatus(await send(mapArt, member.token, create), 403);
      const accepted = await send(mapArt, host.token, create);
      await expectStatus(accepted.clone(), 200);
      const created = { id, anchor, text: create.text, revision: 0, style: create.style, presentation: "plain" };
      expect(await accepted.json()).toMatchObject({ ok: true, textReceipt: created });
      await bothSee([created]);
      await expectStatus(await send(mapArt, host.token, create), 200); // Same creation identity is idempotent.
      await expectStatus(await send(mapArt, host.token, { ...create, text: "Unsaved newer draft" }), 409);
      await expectStatus(await send(mapArt, host.token, { ...create, style: { fontSize: 32 } }), 409);
      await bothSee([created]);
      await expectStatus(await send(mapArt, member.token, edit), 403);
      await expectStatus(await send(mapArt, host.token, edit), 200);
      await expectStatus(await send(mapArt, host.token, edit), 409);
      const updated = { ...created, text: edit.text, revision: 1, style: edit.style };
      await bothSee([updated]);
      const fresh = await signIn(player, "fresh-text-member");
      expect((await getDocFromServer(doc(fresh.db, artPath))).data()).toEqual({ texts: [updated] });
      await expectStatus(await send(mapArt, host.token, { ...create, issuedAt: Date.now() - 11 * 60_000 }), 409);
      await expectStatus(await send(mapArt, host.token, { type: "delete-object", target: { ...edit.target, revision: 1 } }), 200);
      await bothSee([]);
      await expectStatus(await send(mapArt, host.token, create), 409);
      await bothSee([]);
    } finally { stops.forEach((stop) => stop()); }
  }, 30_000);

  it("streams atomic note styling after unlock, not while the note is locked", async () => {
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
      await bothSee(version + 2, { ...marker, positionLocked: true });
      const edit = { type: "edit-scene-note", markerId, text: "Edited sticky", color: "pink",
        style: { size: 4, fontSize: 16, color: "#7f1d1d", bold: true, italic: true, align: "center" }, expectedVersion: version + 2 };
      await expectStatus(await send(tabletop, host.token, { ...edit, expectedVersion: version + 1 }), 409);
      await expectStatus(await send(tabletop, member.token, edit), 403);
      await expectStatus(await send(tabletop, host.token, edit), 409);
      await bothSee(version + 2, { ...marker, positionLocked: true });
      await expectStatus(await send(tabletop, host.token, { ...lock, locked: false, expectedVersion: version + 2 }), 200);
      await expectStatus(await send(tabletop, host.token, { ...edit, expectedVersion: version + 3 }), 200);
      const final = { ...marker, text: edit.text, color: edit.color, style: edit.style };
      await bothSee(version + 4, final);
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

  it("reconciles authenticated layer edits, fencing a second GM and journaling each accepted move once", async () => {
    const oldAudit = process.env.MIDNIGHT_TABLETOP_AUDIT_ENABLED;
    process.env.MIDNIGHT_TABLETOP_AUDIT_ENABLED = "true";
    const watchers: Array<() => void> = [];
    try {
      const id = tableId + "-layers";
      const path = "encounters/" + id;
      const [host, second, member] = await Promise.all([signIn(gm, "layers-host"),
        signIn(secondGm, "layers-second"), signIn(player, "layers-member")]);
      const db = getAdminDb();
      const base = createEncounterDocument({ title: "Synthetic layer test", tabletop: true, participants: [
        { participantId: lead, characterId: "fictional-sheet", userId: gm, label: "Lead", initiative: 10 },
        { participantId: "other", characterId: "fictional-peer-sheet", userId: player, label: "Peer", initiative: 5 },
      ] }, id, gm);
      let state = applyEncounterEvent(base.state, { type: "set-position", participantId: lead, position: initial }).state;
      state = applyEncounterEvent(state, { type: "set-position", participantId: "other", position: destination }).state;
      const ink = { kind: "stroke", id: "layer-ink" };
      const text = { kind: "text", id: "layer-text" };
      const image = { kind: "image", id: "layer-image" };
      await Promise.all([
        db.doc(path).set({ ...base, state }),
        db.doc(path + "/mapArt/image").set({ images: [{ id: image.id, width: 200, height: 140, revision: 0 }] }),
        db.doc(path + "/mapArt/drawing").set({ strokes: [{ id: ink.id, points: [{ x: 0, y: 0 }, { x: 1, y: 1 }], revision: 0 }] }),
        db.doc(path + "/mapArt/text").set({ texts: [{ id: text.id, text: "Fixture", anchor: initial, revision: 0 }] }),
      ]);
      const read = async (token: string) => {
        const response = await layers(new Request("http://localhost/fixture", { headers: { Authorization: "Bearer " + token } }),
          { params: Promise.resolve({ encounterId: id }) });
        await expectStatus(response, 200);
        return await response.json() as { version: number; expected?: string; order: Array<{ kind: string; id: string }> };
      };
      const observe = new Map<Firestore, number>();
      const errors: unknown[] = [];
      for (const { db } of [host, member]) watchers.push(onSnapshot(doc(db, path), (snapshot) => {
        if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) observe.set(db, snapshot.data()?.version);
      }, (error) => errors.push(error)));
      const before = await read(host.token);
      const otherBefore = await read(second.token);
      expect(before.order).toHaveLength(5);
      expect(before.expected).toMatch(/^[a-f0-9]{64}$/);
      expect(otherBefore.expected).toBe(before.expected);
      await expectStatus(await send(reorderLayer, member.token, { target: ink, command: "to-front", expected: before.expected }, id), 404);
      const opposite = { target: ink, command: "to-back", expected: before.expected };
      const head = { target: ink, command: "to-front", expected: before.expected };
      const outcomes = await Promise.all([
        send(reorderLayer, host.token, head, id),
        send(reorderLayer, second.token, opposite, id),
      ]);
      expect(outcomes.map(({ status }) => status).sort()).toEqual([200, 409]);
      const winner = outcomes[0].ok ? gm : secondGm;
      await expectStatus(await send(reorderLayer, host.token, head, id), 409);
      const committed = await read(host.token);
      expect(committed.version).toBe(before.version + 1);
      expect(outcomes[0].ok ? committed.order.at(-1) : committed.order[0]).toEqual(ink);
      const ids = committed.order.map(({ id }) => id);
      expect(ids).toHaveLength(5);
      await vi.waitFor(() => {
        expect(errors).toEqual([]);
        expect(observe.get(host.db)).toBe(committed.version);
        expect(observe.get(member.db)).toBe(committed.version);
      }, { timeout: 8_000 });
      const newMember = await signIn(player, "new-layer-member");
      expect(await read(newMember.token)).toEqual({ version: committed.version, order: committed.order });
      const audit = db.doc(path).collection("tabletopAudit");
      const entries = async () => (await audit.get()).docs.map((entry) => entry.data()).filter((entry) => entry.kind === "canvas-layer-order");
      expect(await entries()).toMatchObject([{ operation: "action", actor: { id: winner, role: "gm" },
        objects: [ink], committedTableVersion: committed.version }]);
      await db.doc(path + "/mapArt/drawing").set({ strokes: [] });
      await expectStatus(await send(reorderLayer, host.token,
        { target: ink, command: "forward", expected: committed.expected }, id), 409);
      const afterDelete = await read(host.token);
      expect(afterDelete.order).toEqual(committed.order.filter(({ id }) => id !== ink.id));
      expect(afterDelete.expected).not.toBe(committed.expected);
      expect(await entries()).toHaveLength(1);
    } finally {
      watchers.forEach((stop) => stop());
      if (oldAudit === undefined) delete process.env.MIDNIGHT_TABLETOP_AUDIT_ENABLED;
      else process.env.MIDNIGHT_TABLETOP_AUDIT_ENABLED = oldAudit;
    }
  }, 30_000);

  it("persists personal preferences across independent sessions without touching the other account or any tabletop", async () => {
    const [owner, member] = await Promise.all([signIn(gm, "prefs-owner"), signIn(player, "prefs-member")]);
    const request = (token: string, patch?: unknown) => new Request("http://localhost/api/account/tabletop-preferences", {
      method: patch === undefined ? "GET" : "PATCH",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      ...(patch === undefined ? {} : { body: JSON.stringify(patch) }),
    });
    const scene = getAdminDb().doc(tablePath);
    const before = (await scene.get()).data()?.version;
    const on = { showObjectActionButtons: true }, off = { showObjectActionButtons: false };
    expect(await (await preferences(request(owner.token))).json()).toEqual(off);
    await expectStatus(await updatePreferences(request(owner.token, { ...on, uid: player })), 400);
    await expectStatus(await updatePreferences(request(owner.token, on)), 200);
    const second = await signIn(gm, "prefs-owner-second");
    expect(await (await preferences(request(second.token))).json()).toEqual(on);
    expect(await (await preferences(request(member.token))).json()).toEqual(off);
    await expectStatus(await updatePreferences(request(member.token, off)), 200);
    expect(await (await preferences(request(owner.token))).json()).toEqual(on);
    await expect(getDocFromServer(doc(member.db, "privateTabletopPreferences", gm))).rejects.toMatchObject({ code: "permission-denied" });
    await expect(getDocFromServer(doc(owner.db, "privateTabletopPreferences", player))).rejects.toMatchObject({ code: "permission-denied" });
    expect((await scene.get()).data()?.version).toBe(before);
  }, 30_000);
});
