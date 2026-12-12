import admin from "firebase-admin";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { applySessionEvent } from "@/modules/session-state";
import { EFFECTS } from "@/lib/powers/effects";
import { disarmCharacter } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { applyEncounterEvent, createCharacterEncounterParticipantId } from "@/modules/encounter-state";
import { getAdminAuth, getAdminDb } from "@/lib/firebaseAdmin";
import { POST as mapArt } from "./[encounterId]/map-art/route";
import { GET as listLayers, POST as layerOrder } from "./[encounterId]/layer-order/route";
import { POST as canvasGroups } from "./[encounterId]/canvas-groups/route";
import { POST as damage } from "./[encounterId]/damage/route";
import { POST as event } from "./[encounterId]/events/route";
import { GET as readAudit, POST as reverseAudit } from "./[encounterId]/audit/route";
import { POST as tableCommand } from "./[encounterId]/tabletop/route";
import { createEncounterDocument } from "@/services/repository/encounter-repo";
import { addTabletopCharacter } from "@/services/repository/tabletop-roster";
import { prepareTabletopCommitAudit, TABLETOP_AUDIT_COLLECTION } from "./tabletop-audit-journal";

const project = "demo-midnight-audit-521";
const authHost = "127.0.0.1:19111";
const databaseHost = "127.0.0.1:18111";
const tableA = "audit-521-a";
const tableB = "audit-521-b";
const reversalTable = "audit-521-reverse";
const tokens: Record<string, string> = {};
let piece: string;
let initialVersion: number;

type Route = (request: Request, context: { params: Promise<{ encounterId: string }> }) => Promise<Response>;
const send = (route: Route, uid: string, encounterId: string, body: object, commandId?: string) => route(new Request("http://localhost/fixture", {
  method: "POST", headers: { Authorization: "Bearer "+tokens[uid], "Content-Type": "application/json",
    ...(commandId ? { "x-midnight-command-id": commandId } : {}) },
  body: JSON.stringify(body),
}), { params: Promise.resolve({ encounterId }) });

const enabled = process.env.MIDNIGHT_AUDIT_EMULATOR === "1";
function isIsolated() {
  return process.env.FIREBASE_PROJECT_ID === project &&
    process.env.FIREBASE_AUTH_EMULATOR_HOST === authHost &&
    process.env.FIRESTORE_EMULATOR_HOST === databaseHost;
}

describe.skipIf(!enabled)("atomic tabletop movement audit in loopback emulators", () => {
  beforeAll(async () => {
    if (!isIsolated() || process.env.MIDNIGHT_TABLETOP_AUDIT_ENABLED !== "true")
      throw new Error("Refusing to run outside isolated audit emulators.");
    admin.initializeApp({ projectId: project });
    const db = getAdminDb();
    db.settings({ ignoreUndefinedProperties: true });
    const auth = getAdminAuth();
    for (const uid of ["gm", "player"]) {
      const email = uid + "@audit-fixture.invalid";
      const password = "synthetic-only-audit";
      await auth.createUser({ uid, email, password });
      if (uid === "gm") await auth.setCustomUserClaims(uid, { admin: true });
      await db.doc("users/" + uid).set({ displayName: uid });
      const response = await fetch("http://" + authHost + "/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fixture", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      });
      const { idToken } = await response.json();
      if (!response.ok || typeof idToken !== "string") throw new Error("Local emulator sign-in failed");
      tokens[uid] = idToken;
    }
    await db.doc("users/player/characters/fictional").set({ userId: "player" });
    for (const id of [tableA, tableB, reversalTable]) {
      const initial = createEncounterDocument({ title: "Synthetic audit", tabletop: true, participants: [] }, id, "gm");
      const placed = addTabletopCharacter({ ...initial, participantUserIds: ["player"] },
        { userId: "player", characterId: "fictional", label: "Fictional", initiative: 0 }, { x: 0, y: 0 });
      piece = Object.keys(placed.state.participants)[0]!;
      initialVersion = placed.version;
      await db.doc("encounters/" + id).set(placed);
    }
  }, 30_000);

  afterAll(async () => {
    if (isIsolated()) await Promise.all(admin.apps.map((app) => app?.delete()));
  });

  it("records one real action and no failed or duplicate entries, and deletes only its own journal", async () => {
    const db = getAdminDb();
    const ref = (id: string) => db.doc("encounters/" + id);
    const audit = (id: string) => ref(id).collection(TABLETOP_AUDIT_COLLECTION);
    const movement = (x: number, expectedVersion: number) => ({
      event: { type: "set-position", participantId: piece, position: { x, y: 0 }, expectedVersion },
    });
    const rejected = await send(event, "player", tableA, movement(3, initialVersion));
    expect(rejected.status, await rejected.clone().text()).toBe(403);
    expect((await audit(tableA).get()).empty).toBe(true);

    const accepted = await send(event, "gm", tableA, movement(4, initialVersion));
    expect(accepted.status, await accepted.clone().text()).toBe(200);
    expect((await audit(tableA).doc("entry-1").get()).data()).toMatchObject({
      tableId: tableA, id: "entry-1", sequence: 1, kind: "set-position",
      actor: { id: "gm", role: "gm" }, subjectIds: [piece], reversible: true,
      expectedTableVersion: initialVersion, committedTableVersion: initialVersion + 1,
    });
    const duplicate = await send(event, "gm", tableA, movement(4, initialVersion));
    expect(duplicate.status).toBe(409);
    const noop = await send(event, "gm", tableA, movement(4, initialVersion + 1));
    expect(noop.status, await noop.clone().text()).toBe(200);
    expect((await audit(tableA).get()).size).toBe(2);

    expect((await send(event, "gm", tableB, movement(5, initialVersion))).status).toBe(200);
    const before = (await ref(tableA).get()).data()!;
    const remove = { type: "remove-table", expectedVersion: before.version };
    const removed = await send(tableCommand, "gm", tableA, remove);
    expect(removed.status, await removed.clone().text()).toBe(200);
    expect((await send(tableCommand, "gm", tableA, remove)).status).toBe(409);
    expect((await send(event, "gm", tableA, movement(7, before.version + 1))).status).toBe(409);
    expect((await audit(tableA).get()).empty).toBe(true);
    expect((await audit(tableB).doc("entry-1").get()).exists).toBe(true);
  }, 30_000);

  it("reverses exactly once, filters hidden subjects, and invalidates redo after a new move", async () => {
    const db = getAdminDb();
    const ref = db.doc("encounters/" + reversalTable);
    const sheet = db.doc("users/player/characters/fictional");
    const move = (x: number, expectedVersion: number) =>
      send(event, "gm", reversalTable, { event: { type: "set-position", position: { x, y: 0 }, participantId: piece, expectedVersion } });
    const audit = (op: "undo" | "redo", version: number, uid = "gm") => send(reverseAudit, uid, reversalTable, {
      op, version, ...(op === "undo" ? { selection: { mode: "latest" } } : {}),
    });
    const page = (uid: string, query = "") => readAudit(new Request("http://localhost/fixture" + query, {
      headers: { Authorization: "Bearer " + tokens[uid] },
    }), { params: Promise.resolve({ encounterId: reversalTable }) });
    const assertStatus = async (response: Response, status: number) => {
      expect(response.status, await response.clone().text()).toBe(status);
      return response;
    };
    const pos = async () => (await ref.get()).data()!.state.participants[piece].position.x;
    const initial = initialVersion;
    await assertStatus(await move(6, initial), 200);
    expect(await pos()).toBe(6);

    await assertStatus(await page("player"), 404);
    await assertStatus(await audit("undo", initial + 1, "player"), 404);
    await sheet.update({ adminHidden: true });
    expect(await (await assertStatus(await page("gm"), 200)).json()).toMatchObject({ entries: [] });
    await assertStatus(await audit("undo", initial + 1), 404);
    expect(await pos()).toBe(6);
    await sheet.update({ adminHidden: false });

    const compensation = await (await assertStatus(await audit("undo", initial + 1), 200)).json();
    expect(compensation).toEqual({ id: (await ref.collection(TABLETOP_AUDIT_COLLECTION).doc("entry-2").get()).data()?.publicId, version: initial + 2 });
    expect(await pos()).toBe(0);
    await assertStatus(await audit("undo", initial + 1), 409);
    await assertStatus(await audit("redo", initial + 2), 200);
    expect(await pos()).toBe(6);
    await assertStatus(await audit("undo", initial + 3), 200);
    expect(await pos()).toBe(0);

    await assertStatus(await move(10, initial + 4), 200);
    await assertStatus(await audit("redo", initial + 5), 409);
    expect(await pos()).toBe(10);
    const first = await (await assertStatus(await page("gm", "?limit=2"), 200)).json();
    const second = await (await assertStatus(await page("gm", "?limit=2&before=" + first.before), 200)).json();
    expect(first.entries.map(({ operation }: { operation: string }) => operation)).toEqual(["action", "undo"]);
    expect(second.entries.map(({ operation }: { operation: string }) => operation)).toEqual(["redo", "undo"]);
    expect(first.entries[0]).not.toHaveProperty("lineage");
    expect((await ref.collection(TABLETOP_AUDIT_COLLECTION).doc("entry-5").get()).data()?.lineage).toBe(1);
    expect(first.entries[0]).not.toHaveProperty("patch");
    expect((await ref.collection(TABLETOP_AUDIT_COLLECTION).doc("entry-3").get()).data())
      .toMatchObject({ operation: "redo", actionIds: ["entry-1"], undoId: "entry-2" });
  }, 30_000);


  it("attributes an ordinary player and preserves a real failed roll with no state write", async () => {
    const db = getAdminDb();
    const table = "audit-521-ordinary-player";
    const ref = db.doc("encounters/" + table);
    const initial = createEncounterDocument({ title: "Synthetic roll", tabletop: true, participants: [] }, table, "gm");
    const placed = addTabletopCharacter({ ...initial, participantUserIds: ["player"] }, {
      userId: "player", characterId: "fictional", label: "Fictional", initiative: 0,
      standUpProfile: { agility: 2, acrobatics: { ranks: 6 } },
    }, { x: 0, y: 0 });
    const state = applyEncounterEvent(placed.state, { type: "start-encounter" }).state;
    await ref.set({ ...placed, state });
    const key = Object.keys(state.participants)[0]!;
    const prone = await send(event, "player", table, {
      event: { type: "drop-prone", participantId: key, expectedVersion: placed.version },
    });
    expect(prone.status, await prone.clone().text()).toBe(200);
    const prior = (await ref.get()).data()!;
    const dice = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      const body = { event: { type: "stand-up", participantId: key, method: "acrobatics", expectedVersion: prior.version } };
      const commandId = "synthetic-test-same-roll";
      const [first, retry] = await Promise.all([
        send(event, "player", table, body, commandId),
        send(event, "player", table, body, commandId),
      ]);
      expect([first.status, retry.status].sort()).toEqual([200, 409]);
      expect(await (first.ok ? first : retry).json()).toMatchObject({ standUpCheck: { d20: 1, outcome: "failure" } });
      expect((await send(event, "player", table, body, commandId)).status).toBe(409);
    } finally {
      dice.mockRestore();
    }
    expect((await ref.get()).data()).toEqual(prior);
    const history = ref.collection(TABLETOP_AUDIT_COLLECTION);
    expect((await history.get()).size).toBe(3);
    expect((await history.doc("entry-1").get()).data()).toMatchObject({
      kind: "drop-prone", actor: { id: "player", role: "player" }, subjectIds: [key], barrier: true,
    });
    expect((await history.doc("entry-2").get()).data()).toMatchObject({
      kind: "stand-up", actor: { id: "player", role: "player" }, subjectIds: [key], barrier: false,
      expectedTableVersion: prior.version, committedTableVersion: prior.version, roll: { d20: 1, outcome: "failure" },
    });
  }, 30_000);


  it("records material sheet offer changes, not repeated writes of an identical offer", async () => {
    const db = getAdminDb();
    const table = "audit-521-offers";
    const ref = db.doc("encounters/" + table);
    const initial = createEncounterDocument({ title: "Synthetic offers", tabletop: true, participants: [] }, table, "gm");
    await ref.set({ ...initial, participantUserIds: ["player"] });
    const offer = { type: "offer-sheet", characterId: "fictional" };
    const withdraw = { type: "withdraw-sheet", characterId: "fictional" };
    for (const command of [offer, offer, withdraw, withdraw]) {
      const response = await send(tableCommand, "player", table, command);
      expect(response.status, await response.clone().text()).toBe(200);
    }
    const journal = ref.collection(TABLETOP_AUDIT_COLLECTION);
    expect((await journal.get()).size).toBe(3);
    expect((await journal.doc("entry-1").get()).data()).toMatchObject({
      kind: "offer-sheet", barrier: true, actor: { id: "player", role: "player" },
    });
    expect((await journal.doc("entry-2").get()).data()).toMatchObject({ kind: "withdraw-sheet", barrier: true });
    expect((await ref.collection("sheetOffers").get()).empty).toBe(true);
  }, 30_000);


  it("logs a committed damage action and dice, without committing a duplicate", async () => {
    const db = getAdminDb();
    const table = "audit-521-damage";
    const ref = db.doc("encounters/" + table);
    const blade = { id: "blade", name: "Synthetic blade", rank: 4,
      effects: EFFECTS.filter(({ id }) => id === "dano"), modifiers: [], descriptors: [] };
    const player = { ...disarmCharacter("player", 4, 6), powers: [blade] };
    const gm = disarmCharacter("gm", 4, 6);
    await db.doc("users/player/characters/" + player.id).set(player);
    await db.doc("users/gm/characters/" + gm.id).set(gm);
    const initial = createEncounterDocument({ title: "Synthetic damage", tabletop: true, participants: [] }, table, "gm");
    const placed = addTabletopCharacter(addTabletopCharacter({ ...initial, participantUserIds: ["player"] }, {
      userId: "player", characterId: player.id, label: "Player", initiative: 20,
    }, { x: 0, y: 0 }), {
      userId: "gm", characterId: gm.id, label: "Target", initiative: 1,
    }, { x: 5, y: 0 });
    const target = Object.values(placed.state.participants).find((member) => member.userId === "gm")!;
    await ref.set({ ...placed, state: applyEncounterEvent(placed.state, { type: "start-encounter" }).state });
    const action = { powerId: blade.id, effectId: "dano", targetId: target.id };
    const commandId = "synthetic-audit-damage";
    const dice = vi.spyOn(Math, "random").mockReturnValue(0.75);
    try {
      const accepted = await send(damage, "player", table, action, commandId);
      expect(accepted.status, await accepted.clone().text()).toBe(200);
      const committed = (await ref.get()).data();
      const duplicate = await send(damage, "player", table, action, commandId);
      expect(duplicate.status).toBe(409);
      expect((await ref.get()).data()).toEqual(committed);
    } finally {
      dice.mockRestore();
    }
    const rows = ref.collection(TABLETOP_AUDIT_COLLECTION);
    expect((await rows.get()).size).toBe(2);
    const saved = (await rows.doc("entry-1").get()).data()!;
    expect(saved).toMatchObject({ actor: { id: "player", role: "player" },
      kind: "damage", barrier: true, subjectIds: expect.arrayContaining([target.id]),
      committedTableVersion: placed.version + 1 });
    expect(saved.dice.faces[0]).toBe(16);
    expect(saved.dice.count).toBe(saved.dice.faces.length);
    expect(saved.patch).toBeUndefined();
  }, 30_000);


  it.skipIf(process.env.MIDNIGHT_AUDIT_BENCHMARK !== "1")("measures a long session and verifies retention and reversal bounds", async () => {
    const db = getAdminDb();
    const samples = 136;
    const measure = async (flag: "true" | "false") => {
      process.env.MIDNIGHT_TABLETOP_AUDIT_ENABLED = flag;
      const id = "audit-521-benchmark-" + flag;
      const ref = db.doc("encounters/" + id);
      let table = createEncounterDocument({ title: "Synthetic benchmark", tabletop: true, participants: [] }, id, "gm");
      for (let index = 0; index < 16; index++) {
        const characterId = "benchmark-" + index;
        await db.doc("users/gm/characters/" + characterId).set({ userId: "gm" });
        table = addTabletopCharacter(table, { userId: "gm", characterId, label: characterId, initiative: 0 },
          { x: index * 5, y: 0 });
      }
      await ref.set(table);
      const piece = Object.keys(table.state.participants)[0]!;
      const timings: number[] = [];
      for (let offset = 0; offset < samples; offset++) {
        const version = table.version + offset;
        const start = performance.now();
        const result = await send(event, "gm", id, {
          event: { type: "set-position", participantId: piece, position: { x: offset % 2 ? 5 : 10, y: 0 }, expectedVersion: version },
        });
        timings.push(performance.now() - start);
        expect(result.status, await result.text()).toBe(200);
      }
      const journal = ref.collection(TABLETOP_AUDIT_COLLECTION);
      const rows = await journal.orderBy("entrySequence").get();
      expect(rows.size).toBe(flag === "true" ? 128 : 0);
      if (flag === "true") {
        expect(rows.docs[0]?.id).toBe("entry-9");
        expect(rows.docs.at(-1)?.id).toBe("entry-136");
        const result = await send(reverseAudit, "gm", id, {
          op: "undo", version: table.version + samples, selection: { mode: "through", actionId: rows.docs[0]?.data().publicId },
        });
        expect(result.status, await result.clone().text()).toBe(409);
        expect(await result.json()).toEqual({ reason: "limit" });
        expect((await ref.get()).data()?.version).toBe(table.version + samples);
        const start = performance.now();
        const page = await readAudit(new Request("http://localhost/audit?limit=30", {
          headers: { Authorization: "Bearer " + tokens.gm },
        }), { params: Promise.resolve({ encounterId: id }) });
        const pageMs = performance.now() - start;
        expect(page.status).toBe(200);
        const listed = await page.json();
        expect(listed.entries).toHaveLength(30);
        expect(listed.before).toBe((await journal.doc("entry-107").get()).data()?.publicId);
        console.info("AUDIT_BENCHMARK_PAGE " + JSON.stringify({ limit: 30, ms: pageMs,
          meanEntryJsonBytes: Math.round(rows.docs.reduce((total, row) =>
            total + Buffer.byteLength(JSON.stringify(row.data())), 0) / rows.size) }));
      }
      const steady = timings.slice(12).sort((a, b) => a - b);
      console.info("AUDIT_BENCHMARK_COMMAND " + JSON.stringify({ flag, samples: steady.length, entries: rows.size,
        p50: steady[Math.floor(steady.length * 0.50)], p95: steady[Math.floor(steady.length * 0.95)] }));
    };
    try {
      await measure("false");
      await measure("true");
    } finally { process.env.MIDNIGHT_TABLETOP_AUDIT_ENABLED = "true"; }
  }, 180_000);


  it("journals material canvas actions but not pointer previews or repeated text", async () => {
    const db = getAdminDb();
    const table = "audit-521-canvas";
    const ref = db.doc("encounters/" + table);
    const initial = createEncounterDocument({ title: "Synthetic canvas", tabletop: true, participants: [] }, table, "gm");
    await ref.set({ ...initial, participantUserIds: ["player"] });
    const command = (id: string, x: number) => ({ type: "create-text", id, text: "Synthetic annotation", anchor: { x, y: 0 } });
    const status = async (response: Response, expected: number) => {
      expect(response.status, await response.clone().text()).toBe(expected);
      return response;
    };
    await status(await send(mapArt, "player", table, command("text-a", 0)), 403);
    for (const id of ["text-a", "text-a", "text-b"]) await status(await send(mapArt, "gm", table, command(id, id === "text-a" ? 0 : 2)), 200);
    await status(await send(mapArt, "gm", table, { type: "pointer", point: { x: 2, y: 2 } }), 200);
    await status(await send(mapArt, "gm", table, { type: "edit-text", target: { kind: "text", id: "text-a", revision: 0 },
      text: "Synthetic annotation" }), 200);
    const layers = await (await status(await listLayers(new Request("http://localhost/fixture", {
      headers: { Authorization: "Bearer " + tokens.gm },
    }), { params: Promise.resolve({ encounterId: table }) }), 200)).json();
    await status(await send(layerOrder, "gm", table, {
      target: layers.order[0], expected: layers.expected, command: "forward",
    }), 200);
    const group = await (await status(await send(canvasGroups, "gm", table, {
      type: "group", expectedVersion: initial.version + 1,
      members: ["text-a", "text-b"].map((id) => ({ kind: "text", id, revision: 0 })),
    }), 200)).json();
    const journal = ref.collection(TABLETOP_AUDIT_COLLECTION);
    const ordered = (await journal.orderBy("entrySequence").get()).docs.map((row) => row.data());
    expect(ordered.map((row) => row.kind)).toEqual([
      "canvas-create-text", "canvas-create-text", "canvas-layer-order", "canvas-group",
    ]);
    expect(ordered.every((row) => row.barrier && row.patch === undefined)).toBe(true);
    expect(ordered.at(-1)?.objects).toContainEqual({ kind: "group", id: group.createdId });
    expect(JSON.stringify(ordered)).not.toContain("Synthetic annotation");
  }, 30_000);


  it("selectively undoes one token's visible movements without changing an independent token", async () => {
    const db = getAdminDb();
    const id = "audit-521-selective";
    const map = db.doc("encounters/" + id);
    let document = createEncounterDocument({ title: "Synthetic selective undo", tabletop: true, participants: [] }, id, "gm");
    for (const [key, x] of [["left", 0], ["right", 5]] as const) {
      await db.doc("users/gm/characters/" + key).set({ userId: "gm" });
      document = addTabletopCharacter(document, { userId: "gm", characterId: key, label: key, initiative: 0 }, { x, y: 0 });
    }
    await map.set(document);
    const [left, right] = Object.keys(document.state.participants);
    let version = document.version;
    for (const [piece, x] of [[left, 10], [right, 15], [left, 20]] as const) {
      const moved = await send(event, "gm", id, {
        event: { type: "set-position", participantId: piece, position: { x, y: 0 }, expectedVersion: version++ },
      });
      expect(moved.status, await moved.clone().text()).toBe(200);
    }
    const undo = (ids: string[]) => send(reverseAudit, "gm", id, {
      op: "undo", version, selection: { mode: "selected", actionIds: ids },
    });
    const journal = map.collection(TABLETOP_AUDIT_COLLECTION);
    const leftFirst = (await journal.doc("entry-1").get()).data()?.publicId;
    const leftLast = (await journal.doc("entry-3").get()).data()?.publicId;
    const refused = await undo([leftFirst]);
    expect(refused.status).toBe(409);
    expect(await refused.json()).toEqual({ reason: "dependent-action" });

    const search = new URLSearchParams({ role: "gm", actor: "gm", kind: "set-position", subject: left!, round: "0" });
    const response = await readAudit(new Request("http://localhost/audit?" + search, {
      headers: { Authorization: "Bearer " + tokens.gm },
    }), { params: Promise.resolve({ encounterId: id }) });
    expect(response.status).toBe(200);
    const { entries } = await response.json();
    expect(entries.map((row: { id: string }) => row.id)).toEqual([leftLast, leftFirst]);
    const undone = await undo(entries.map((row: { id: string }) => row.id));
    expect(undone.status, await undone.clone().text()).toBe(200);
    const participants = (await map.get()).data()!.state.participants;
    expect(participants[left!].position.x).toBe(0);
    expect(participants[right!].position.x).toBe(15);
  }, 30_000);


  it("paginates only visible history and never exposes private or raw ordering identifiers", async () => {
    const db = getAdminDb();
    const id = "audit-521-opaque";
    const ref = db.doc("encounters/" + id);
    const initial = createEncounterDocument({ title: "Synthetic privacy", tabletop: true, participants: [] }, id, "gm");
    const table = addTabletopCharacter(initial,
      { userId: "gm", characterId: "opaque-fixture", label: "Opaque", initiative: 0 }, { x: 0, y: 0 });
    await db.doc("users/gm/characters/opaque-fixture").set({ userId: "gm" });
    await ref.set(table);
    const piece = Object.keys(table.state.participants)[0]!;
    const move = (x: number, version: number) => send(event, "gm", id,
      { event: { type: "set-position", participantId: piece, position: { x, y: 0 }, expectedVersion: version } });
    expect((await move(5, table.version)).status).toBe(200);
    await db.runTransaction(async (tx) => {
      const raw = (await tx.get(ref)).data()!;
      const audit = await prepareTabletopCommitAudit(tx, ref, { ...table, version: raw.version }, raw,
        { id: "gm", role: "gm" }, { type: "synthetic-private-event", privateRecord: true });
      audit!.markSecondaryWrite();
      audit!.finish();
    });
    expect((await move(10, table.version + 1)).status).toBe(200);
    const journal = ref.collection(TABLETOP_AUDIT_COLLECTION);
    const [older, hidden, newer] = await Promise.all([1, 2, 3].map(async (sequence) =>
      (await journal.doc("entry-" + sequence).get()).data()?.publicId));
    const page = (suffix = "") => readAudit(new Request("http://localhost/audit?limit=1" + suffix, {
      headers: { Authorization: "Bearer " + tokens.gm },
    }), { params: Promise.resolve({ encounterId: id }) });
    const first = await (await page()).json();
    expect(first.entries.map((row: { id: string }) => row.id)).toEqual([newer]);
    expect(first.before).toBe(newer);
    const last = await (await page("&before=" + newer)).json();
    expect(last.entries.map((row: { id: string }) => row.id)).toEqual([older]);
    expect(last.before).toBeNull();
    expect((await page("&before=" + hidden)).status).toBe(404);
    expect((await page("&before=entry-2")).status).toBe(400);
    const serialized = JSON.stringify([first, last]);
    expect(serialized).not.toMatch(/synthetic-private-event|entry-[0-9]+|lineage|sequence|objects/);
    expect(serialized).not.toContain(hidden);
  }, 30_000);


  it("replays a move and lock in safe order for cascaded undo and redo", async () => {
    const db = getAdminDb();
    const id = "audit-521-lock";
    const map = db.doc("encounters/" + id);
    const initial = createEncounterDocument({ title: "Synthetic position lock", tabletop: true, participants: [] }, id, "gm");
    const table = addTabletopCharacter(initial, { userId: "gm", characterId: "lock-fixture", label: "Lock", initiative: 0 }, { x: 0, y: 0 });
    await db.doc("users/gm/characters/lock-fixture").set({ userId: "gm" });
    await map.set(table);
    const participantId = Object.keys(table.state.participants)[0]!;
    const apply = (value: object, expectedVersion: number) =>
      send(event, "gm", id, { event: { ...value, participantId, expectedVersion } });
    expect((await apply({ type: "set-position", position: { x: 5, y: 0 } }, table.version)).status).toBe(200);
    expect((await apply({ type: "set-position-lock", anchor: "token", locked: true }, table.version + 1)).status).toBe(200);
    const cursor = (await map.collection(TABLETOP_AUDIT_COLLECTION).doc("entry-1").get()).data()?.publicId;
    const checkBlocked = async (publicId: string, version: number) => {
      const stored = (await map.get()).data();
      const journal = map.collection(TABLETOP_AUDIT_COLLECTION);
      const beforeCount = (await journal.get()).size;
      const blocked = await send(reverseAudit, "gm", id, {
        op: "undo", version, selection: { mode: "selected", actionIds: [publicId] },
      });
      expect(blocked.status).toBe(409);
      expect(await blocked.json()).toEqual({ reason: "dependent-action" });
      expect((await map.get()).data()).toEqual(stored);
      expect((await journal.get()).size).toBe(beforeCount);
    };
    await checkBlocked(cursor, table.version + 2);
    const undo = await send(reverseAudit, "gm", id, {
      op: "undo", version: table.version + 2, selection: { mode: "through", actionId: cursor },
    });
    expect(undo.status, await undo.clone().text()).toBe(200);
    const position = async () => (await map.get()).data()!.state.participants[participantId];
    expect((await position()).position.x).toBe(0);
    expect((await position()).positionLocked).toBeUndefined();
    const redo = await send(reverseAudit, "gm", id, { op: "redo", version: table.version + 3 });
    expect(redo.status, await redo.clone().text()).toBe(200);
    expect(await position()).toMatchObject({ position: { x: 5 }, positionLocked: true });
    expect((await apply({ type: "set-position-lock", anchor: "token", locked: false }, table.version + 4)).status).toBe(200);
    expect((await apply({ type: "set-position", position: { x: 8, y: 0 } }, table.version + 5)).status).toBe(200);
    const unlockId = (await map.collection(TABLETOP_AUDIT_COLLECTION).doc("entry-5").get()).data()?.publicId;
    await checkBlocked(unlockId, table.version + 6);
    const reverted = await send(reverseAudit, "gm", id, {
      op: "undo", version: table.version + 6, selection: { mode: "through", actionId: unlockId },
    });
    expect(reverted.status, await reverted.clone().text()).toBe(200);
    expect(await position()).toMatchObject({ position: { x: 5 }, positionLocked: true });
  }, 30_000);


  it("records the initiative faces actually consumed by the shared combat command", async () => {
    const db = getAdminDb();
    const table = "audit-521-initiative";
    const ref = db.doc("encounters/" + table);
    const id = createCharacterEncounterParticipantId("gm", "initiative-fixture");
    const initial = createEncounterDocument({ title: "Synthetic initiative", tabletop: true, participants: [] }, table, "gm");
    const placed = addTabletopCharacter(initial, {
      userId: "gm", characterId: "initiative-fixture", label: "Initiative", initiative: 0,
      initiativeProfile: { id, agility: 2, dodge: 0, awareness: 0, improvedInitiativeRanks: 0 },
    }, { x: 0, y: 0 });
    await ref.set(placed);
    const opened = await send(event, "gm", table, { event: { type: "start-encounter" } });
    expect(opened.status, await opened.clone().text()).toBe(200);
    const row = (await ref.collection(TABLETOP_AUDIT_COLLECTION).doc("entry-1").get()).data()!;
    expect(row).toMatchObject({ kind: "start-encounter", actor: { id: "gm", role: "gm" }, dice: { count: 1 } });
    const [die] = row.dice.faces;
    expect(die).toBeGreaterThanOrEqual(1);
    expect(die).toBeLessThanOrEqual(20);
  }, 30_000);


  it("records the consumed wake-hearing roll when the sleeper does not wake", async () => {
    const db = getAdminDb();
    const table = "audit-521-hearing";
    const ref = db.doc("encounters/" + table);
    const actorSheet = { ...disarmCharacter("player", 0, 0),
      skills: INITIAL_SKILLS.filter(({ id }) => id === "PERCEPCAO").map((skill) => ({ ...skill, value: 1 })) };
    await db.doc("users/player/characters/" + actorSheet.id).set(actorSheet);
    const initial = createEncounterDocument({ title: "Synthetic hearing", tabletop: true, participants: [] }, table, "gm");
    const placed = addTabletopCharacter(addTabletopCharacter({ ...initial, participantUserIds: ["player"] }, {
      userId: "player", characterId: actorSheet.id, label: "Sleeper", initiative: 0,
    }, { x: 0, y: 0 }), {
      userId: "gm", characterId: "sound-source", label: "Source", initiative: 0,
    }, { x: 45, y: 0 });
    const participantId = createCharacterEncounterParticipantId("player", actorSheet.id);
    const sourceParticipantId = createCharacterEncounterParticipantId("gm", "sound-source");
    const session = applySessionEvent(placed.session!, {
      type: "apply-condition", condition: {
        id: "sleep", conditionId: "asleep", participantId, label: "asleep", components: ["condition"],
      },
    }).state;
    await ref.set({ ...placed, session });
    const heard = await send(event, "gm", table, {
      event: { type: "roll-wake-hearing", participantId, sourceParticipantId, expectedVersion: placed.version,
        barrier: "wall", subtle: true },
    });
    expect(heard.status, await heard.clone().text()).toBe(200);
    expect(await heard.json()).toMatchObject({ encounter: { state: { lastWakeHearing: { woke: false } } } });
    const row = (await ref.collection(TABLETOP_AUDIT_COLLECTION).doc("entry-1").get()).data()!;
    expect(row).toMatchObject({ kind: "roll-wake-hearing", dice: { count: 1 } });
    expect(row.dice.faces).toHaveLength(1);
    expect((await ref.get()).data()?.session).toEqual(session);
  }, 30_000);

});
