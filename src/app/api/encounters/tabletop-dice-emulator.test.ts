import admin from "firebase-admin";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getAdminAuth, getAdminDb } from "@/lib/firebaseAdmin";
import { diceTablePreference, diceViewerPreference } from "@/lib/tabletop-dice-storage";
import { GET } from "./[encounterId]/dice-receipts/route";
import { scheduleOwnDice } from "./actor-attack-dice";
import { DICE_RECEIPTS, prepareDiceReceipt } from "./tabletop-dice-receipts";

const deferred = vi.hoisted(() => [] as Array<() => void | Promise<void>>);
vi.mock("next/server", async (load) => ({
  ...(await load<typeof import("next/server")>()),
  after: (task: () => void | Promise<void>) => { deferred.push(task); },
}));

const project = "demo-midnight-dice-522";
const authHost = "127.0.0.1:19122";
const firestoreHost = "127.0.0.1:18122";
const tableId = "synthetic-dice";
const role = { gm: true, player: false, outsider: false } as const;
const uidByRole = Object.keys(role) as Array<keyof typeof role>;
const tokens = new Map<string, string>();

function isIsolated() {
  return process.env.FIREBASE_PROJECT_ID === project &&
    process.env.FIREBASE_AUTH_EMULATOR_HOST === authHost &&
    process.env.FIRESTORE_EMULATOR_HOST === firestoreHost;
}

async function read(uid: string, cursor?: string) {
  const url = new URL("http://localhost/api/encounters/" + tableId + "/dice-receipts");
  if (cursor) url.searchParams.set("after", cursor);
  return GET(new Request(url, { headers: { Authorization: "Bearer " + tokens.get(uid) } }),
    { params: Promise.resolve({ encounterId: tableId }) });
}

describe.skipIf(process.env.MIDNIGHT_DICE_EMULATOR !== "1")("dice delivery against isolated Auth and Firestore", () => {
  beforeAll(async () => {
    if (!isIsolated()) throw new Error("Refusing to run outside the dedicated loopback emulators.");
    admin.initializeApp({ projectId: project });
    const db = getAdminDb();
    for (const uid of uidByRole) {
      const email = uid + "@dice-fixture.invalid";
      const password = "synthetic-only-dice";
      await getAdminAuth().createUser({ uid, email, password });
      if (role[uid]) await getAdminAuth().setCustomUserClaims(uid, { admin: true });
      await db.doc("users/" + uid).set({ displayName: uid });
      await diceViewerPreference(db, uid).set({ enabled: true, shareOwnRolls: role[uid] });
      const response = await fetch("http://" + authHost + "/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fixture", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      });
      const { idToken } = await response.json();
      if (!response.ok || typeof idToken !== "string") throw new Error("Isolated emulator sign-in failed.");
      tokens.set(uid, idToken);
    }
  }, 45_000);

  afterAll(async () => {
    if (isIsolated()) await Promise.all(admin.apps.map((app) => app?.delete()));
  });

  it("sends exact fresh faces to the right viewers without exposing a hidden or private roll", async () => {
    const db = getAdminDb();
    const table = db.collection("encounters").doc(tableId);
    const hidden = db.doc("users/gm/characters/hidden");
    await hidden.set({ userId: "gm", adminHidden: true });
    await table.set({
      tabletop: true, status: "active", version: 1, adminId: "gm", participantUserIds: ["player"],
      state: { participants: {
        visible: { kind: "object" },
        concealed: { kind: "character", userId: "gm", characterId: "hidden" },
      } },
    });
    const start = await (await read("player")).json();
    expect(start).toMatchObject({ eligible: true, receipts: [] });
    const committedAt = new Date();
    await table.update({ version: 2, updatedAt: committedAt });
    scheduleOwnDice(table, { uid: "gm", isAdministrator: true }, { version: 2, updatedAt: committedAt },
      { faces: [3], subjectIds: ["concealed"] });
    expect((await table.collection(DICE_RECEIPTS).get()).empty).toBe(true);
    expect(deferred).toHaveLength(1);
    await deferred.shift()?.();

    for (const [version, subject, die] of [[3, "visible", 16], [4, "concealed", 9]] as const) {
      await table.update({ version });
      await db.runTransaction(async (tx) => {
        const stage = await prepareDiceReceipt(tx, table, {
          rollerId: "gm", rollerRole: "gm", audience: "eligible-table",
        }, version - 1, version);
        if (!stage) throw new Error("Missing expected fixture receipt.");
        stage(version, [die], 1, [subject]);
      });
    }
    const [player, gmResponse, outsider, newViewer] = await Promise.all([
      read("player", start.after), read("gm", start.after), read("outsider", start.after), read("player"),
    ]);
    expect(player.status, await player.clone().text()).toBe(200);
    expect((await player.json()).receipts).toEqual([{ id: expect.any(String), faces: [16] }]);
    const gm = await gmResponse.json();
    expect(gm.receipts.map(({ faces }: { faces: number[] }) => faces)).toEqual([[3], [16], [9]]);
    expect(outsider.status).toBe(404);
    expect(await newViewer.json()).toMatchObject({ receipts: [] });

    await diceViewerPreference(db, "gm").update({ shareOwnRolls: false });
    expect(await (await read("player", start.after)).json()).toMatchObject({ receipts: [] });
    await diceTablePreference(table, "player").set({ eligible: false });
    expect(await (await read("player", start.after)).json()).toMatchObject({ eligible: false, receipts: [] });
  }, 45_000);
});
