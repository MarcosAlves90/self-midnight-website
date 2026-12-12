import admin from "firebase-admin";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getAdminAuth, getAdminDb } from "@/lib/firebaseAdmin";
import { POST as event } from "./[encounterId]/events/route";
import { POST as tableCommand } from "./[encounterId]/tabletop/route";
import { createEncounterDocument } from "@/services/repository/encounter-repo";
import { addTabletopCharacter } from "@/services/repository/tabletop-roster";
import { TABLETOP_AUDIT_COLLECTION } from "./tabletop-audit-journal";

const project = "demo-midnight-audit-521";
const authHost = "127.0.0.1:19111";
const databaseHost = "127.0.0.1:18111";
const tableA = "audit-521-a";
const tableB = "audit-521-b";
const tokens: Record<string, string> = {};
let piece: string;
let initialVersion: number;

type Route = (request: Request, context: { params: Promise<{ encounterId: string }> }) => Promise<Response>;
const send = (route: Route, uid: string, encounterId: string, body: object) => route(new Request("http://localhost/fixture", {
  method: "POST", headers: { Authorization: "Bearer "+tokens[uid], "Content-Type": "application/json" },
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
    for (const id of [tableA, tableB]) {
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
});
