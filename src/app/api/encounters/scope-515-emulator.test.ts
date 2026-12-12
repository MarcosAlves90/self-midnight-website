import admin from "firebase-admin";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { getAdminAuth, getAdminDb } from "@/lib/firebaseAdmin";
import { tabletopGmTurnVersionHeader } from "@/lib/tabletop-gm-turn-request";
import { disarmCharacter, disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { POST as event } from "@/app/api/encounters/[encounterId]/events/route";
import { POST as damage } from "@/app/api/encounters/[encounterId]/damage/route";
import { POST as account } from "@/app/api/encounters/[encounterId]/tabletop/accounts/route";

const project = "demo-midnight-scope-515";
const authHost = "127.0.0.1:19090";
const databaseHost = "127.0.0.1:18081";
const gm = "synthetic-gm";
const otherGm = "synthetic-second-gm";
const holder = "holder";
const guest = "actor";
const password = "Synthetic-only-midnight-515";
const tokens: Record<string, string> = {};
const visible = "scope-515-visible";
const own = "scope-515-own";
const member = "scope-515-member";
const activate = (version: number) => ({ type: "manage-personal-size", participantId: "actor", powerId: "growth",
  operation: "activate", expectedVersion: version });

type Route = (request: Request, context: { params: Promise<{ encounterId: string }> }) => Promise<Response>;

async function request(handler: Route, uid: string, id: string, body: object, version?: number) {
  if (!tokens[uid]) throw new Error("Missing synthetic local token");
  return handler(new Request("http://localhost/api/encounters/"+id, {
    method: "POST", headers: { Authorization: "Bearer "+tokens[uid], "Content-Type": "application/json",
      ...(version === undefined ? {} : { [tabletopGmTurnVersionHeader]: String(version) }) },
    body: JSON.stringify(body),
  }), { params: Promise.resolve({ encounterId: id }) });
}

async function expectStatus(response: Response, status: number) {
  expect(response.status, await response.clone().text()).toBe(status);
}

describe.skipIf(process.env.MIDNIGHT_SCOPE_EMULATOR !== "1")("synthetic accounts, real local Auth and Firestore for cross-account table turns", () => {
  beforeAll(async () => {
    if (process.env.FIREBASE_PROJECT_ID !== project ||
        process.env.FIREBASE_AUTH_EMULATOR_HOST !== authHost ||
        process.env.FIRESTORE_EMULATOR_HOST !== databaseHost)
      throw new Error("Refusing to run the test outside the isolated loopback demo emulators.");
    const auth = getAdminAuth();
    const db = getAdminDb();
    db.settings({ ignoreUndefinedProperties: true });
    for (const uid of [gm, otherGm, holder, guest]) {
      const email = uid+"@synthetic.invalid";
      await auth.createUser({ uid, email, password });
      if (uid === gm || uid === otherGm) await auth.setCustomUserClaims(uid, { admin: true });
      await db.collection("users").doc(uid).set({ displayName: uid });
      const res = await fetch("http://"+authHost+"/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=synthetic-only", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      });
      if (!res.ok) throw new Error("Local emulator sign-in returned "+res.status);
      const body = await res.json();
      if (typeof body.idToken !== "string") throw new Error("Local emulator failed to return a synthetic token");
      tokens[uid] = body.idToken;
    }
    const growth = { id: "growth", name: "Crescimento", rank: 4,
      effects: EFFECTS.filter(({ id }) => id === "crescimento"), modifiers: [], descriptors: [] };
    const blast = { id: "blast", name: "Rajada de teste", rank: 4,
      effects: EFFECTS.filter(({ id }) => id === "dano"), modifiers: [], descriptors: [] };
    const fixture = disarmFixture();
    await db.doc("users/"+guest+"/characters/"+fixture.actor.id).set({ ...fixture.actor, powers: [growth, blast] });
    await db.doc("users/"+holder+"/characters/"+fixture.holder.id).set(fixture.holder);
    const owned = disarmCharacter(gm, 4, 6);
    await db.doc("users/"+gm+"/characters/"+owned.id).set({ ...owned, powers: [growth], adminHidden: true });
    const doc = { adminId: gm, title: "Mesa sintética", status: "active", version: 3, tabletop: true,
      state: fixture.encounter, session: fixture.session, participantUserIds: [holder],
      createdAt: new Date(0), updatedAt: new Date(0) };
    await db.doc("encounters/"+visible).set(doc);
    await db.doc("encounters/"+member).set({ ...doc, participantUserIds: [holder, guest] });
    await db.doc("encounters/"+own).set({ ...doc, state: { ...fixture.encounter, participants: {
      ...fixture.encounter.participants,
      actor: { ...fixture.encounter.participants.actor, userId: gm, characterId: owned.id },
    } } });
  }, 55000);

  afterAll(async () => {
    if (process.env.FIREBASE_PROJECT_ID === project &&
        process.env.FIREBASE_AUTH_EMULATOR_HOST === authHost && process.env.FIRESTORE_EMULATOR_HOST === databaseHost) {
      await Promise.all(admin.apps.filter((app) => app?.options.credential).map((app) => app?.delete()));
    }
  });

  it("runs a visible absent owner's turn, rejects another non-GM, and rechecks a newly hidden placed sheet", async () => {
    const db = getAdminDb();
    const original = db.doc("users/"+guest+"/characters/char-"+guest);
    const selection = { action: "gm-active-sheet", expectedVersion: 3 };
    const select = await request(account, gm, visible, selection);
    await expectStatus(select, 200);
    expect(await select.json()).toEqual({ participantId: "actor" });
    await expectStatus(await request(event, holder, visible, { event: activate(3) }), 403);
    const savedSheet = (await original.get()).data();
    const sized = await request(event, gm, visible, { event: activate(3) });
    await expectStatus(sized, 200);
    const afterSize = (await sized.json()).encounter;
    expect(afterSize.session.participants.actor.activePersonalSize?.powerId).toBe("growth");
    const attacked = await request(damage, gm, visible, { powerId: "blast", effectId: "dano", targetId: "holder" },
      afterSize.version);
    await expectStatus(attacked, 200);
    const afterAttack = (await attacked.json()).encounter;
    expect(afterAttack.state.actionsByParticipant.actor.standard).toBe(0);
    expect(afterAttack.participantUserIds).toEqual([holder]);
    expect(afterAttack.state.participants.actor.userId).toBe(guest);
    expect((await original.get()).data()).toEqual(savedSheet);

    await original.update({ adminHidden: true });
    const neutral = await request(account, otherGm, visible, { ...selection, expectedVersion: afterAttack.version });
    await expectStatus(neutral, 200);
    expect(await neutral.json()).toEqual({ participantId: null });
    const denied = await request(event, otherGm, visible, { event: { ...activate(afterAttack.version), operation: "end" } });
    await expectStatus(denied, 403);
    expect(JSON.stringify(await denied.json())).not.toContain(guest);
    expect((await db.doc("encounters/"+visible).get()).data()?.version).toBe(afterAttack.version);
    await expectStatus(await request(event, gm, visible, { event: { type: "advance-turn" } }), 200);
  }, 45000);

  it("keeps a normal table member's own sheet actions on the original permission path", async () => {
    const response = await request(event, guest, member, { event: activate(3) });
    await expectStatus(response, 200);
    const result = (await response.json()).encounter;
    expect(result.session.participants.actor.activePersonalSize?.powerId).toBe("growth");
    expect(result.participantUserIds).toEqual([holder, guest]);
  }, 25000);

  it("keeps an administrator's own hidden sheet usable but unavailable to another administrator", async () => {
    const body = { event: { type: "begin-defend", participantId: "actor", expectedVersion: 3 } };
    await expectStatus(await request(event, otherGm, own, body), 403);
    const response = await request(event, gm, own, body);
    await expectStatus(response, 200);
    expect((await response.json()).encounter.state.participants.actor.defending).toBeTruthy();
  }, 25000);
});
