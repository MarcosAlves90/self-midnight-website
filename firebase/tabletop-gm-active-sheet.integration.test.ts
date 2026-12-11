import { randomUUID } from "node:crypto";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as applyEvent } from "../src/app/api/encounters/[encounterId]/events/route";
import { POST as placePiece } from "../src/app/api/encounters/[encounterId]/tabletop/route";
import { POST as readAccounts } from "../src/app/api/encounters/[encounterId]/tabletop/accounts/route";
import { applyEncounterEvent, createCharacterEncounterParticipantId } from "../src/modules/encounter-state";
import { createEncounterDocument } from "../src/services/repository/encounter-repo";

const firebase = vi.hoisted(() => {
  const identities = new Set(["keeper", "other-admin", "guest", "nonmember", "placement-owner"]);
  const isAdmin = (uid: string) => uid === "keeper" || uid === "other-admin";
  return {
    getAdminDb: vi.fn(),
    verifyIdToken: async (uid: string) => {
      if (!identities.has(uid)) throw new Error("Invalid fixture identity");
      return { uid, admin: isAdmin(uid) };
    },
    getAdminAuth: () => ({
      getUser: async (uid: string) => {
        if (!identities.has(uid)) throw new Error("Unknown fixture account");
        return { uid, disabled: false, customClaims: { admin: isAdmin(uid) } };
      },
    }),
  };
});
vi.mock("@/lib/firebaseAdmin", () => firebase);

const integration = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

integration("hosted GM control of an active tabletop sheet", () => {
  let app: ReturnType<typeof initializeApp>;
  let db: ReturnType<typeof getFirestore>;

  beforeAll(() => {
    if (!/^(localhost|127\.0\.0\.1):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? "")) {
      throw new Error("This fixture requires a loopback Firestore emulator");
    }
    app = initializeApp({ projectId: "demo-midnight-gm-active-sheet" }, "gm-active-" + randomUUID());
    db = getFirestore(app);
    firebase.getAdminDb.mockReturnValue(db);
  }, 45000);
  afterAll(async () => { if (app) await deleteApp(app); });

  async function scenario(ownerId: "nonmember" | "placement-owner" | "other-admin" | "keeper" | "guest", hidden = false, placed = true) {
    const encounterId = "gm-active-sheet-" + randomUUID();
    const characterId = "sheet-" + randomUUID();
    const participantId = createCharacterEncounterParticipantId(ownerId, characterId);
    const encounter = db.doc("encounters/" + encounterId);
    const owner = db.doc("users/" + ownerId);
    const sheet = owner.collection("characters").doc(characterId);
    const table = createEncounterDocument({
      title: "Synthetic cross-account table", tabletop: true,
      participants: placed ? [{ participantId, userId: ownerId, characterId, label: "Table piece", initiative: 10 }] : [],
    }, encounterId, "keeper");
    const active = placed ? applyEncounterEvent(table.state, { type: "start-encounter" }).state : table.state;
    if (placed) expect(active.activeParticipantId).toBe(participantId);

    const batch = db.batch();
    batch.set(encounter, { ...table, participantUserIds: ["guest"], state: active });
    batch.set(owner, { displayName: "Fixture account", disabled: false });
    batch.set(sheet, {
      userId: ownerId, adminHidden: hidden, identity: { heroName: "Synthetic sheet" },
    });
    await batch.commit();
    const context = { params: Promise.resolve({ encounterId }) };
    const post = async (
      handler: typeof applyEvent | typeof readAccounts | typeof placePiece, uid: string, body: object, status: number,
    ) => {
      const response = await handler(new Request("http://localhost/tabletop", {
        method: "POST",
        headers: { Authorization: "Bearer " + uid, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }), context);
      const data = await response.json();
      expect(response.status, JSON.stringify(data)).toBe(status);
      return data;
    };

    return {
      characterId, participantId, encounter, owner, sheet,
      visible: () => post(readAccounts, "keeper", { action: "sheets", userId: ownerId }, 200),
      scoped: (expectedVersion = table.version) =>
        post(readAccounts, "keeper", { action: "gm-active-sheet", expectedVersion }, 200),
      defend: (uid: string, status: number, expectedVersion = table.version) =>
        post(applyEvent, uid, { event: { type: "begin-defend", participantId, expectedVersion } }, status),
      place: (uid: string, status: number) => post(placePiece, uid, {
        type: "add-account-sheet", userId: ownerId, characterId, position: { x: 10, y: 0 },
        expectedVersion: table.version,
      }, status),
      start: () => post(applyEvent, "keeper", { event: { type: "start-encounter", combatantIds: [participantId] } }, 200),
      before: (await encounter.get()).data(),
    };
  }

  it("lets a GM but not a regular member act on an eligible active nonmember sheet", async () => {
    const fixture = await scenario("nonmember");
    expect(await fixture.visible()).toMatchObject({ sheets: [{ characterId: fixture.characterId }] });
    expect(await fixture.scoped()).toEqual({ participantId: fixture.participantId });
    expect(await fixture.scoped(2)).toEqual({ participantId: null });
    await fixture.defend("guest", 403);
    await fixture.defend("keeper", 403, 2);
    expect((await fixture.encounter.get()).data()).toEqual(fixture.before);

    const sheet = (await fixture.sheet.get()).data();
    const owner = (await fixture.owner.get()).data();
    await fixture.defend("keeper", 200);
    const persisted = (await fixture.encounter.get()).data();
    expect(persisted).toMatchObject({
      adminId: "keeper", participantUserIds: ["guest"], version: 2,
      state: { participants: { [fixture.participantId]: { userId: "nonmember", defending: true } } },
    });
    expect((await fixture.sheet.get()).data()).toEqual(sheet);
    expect((await fixture.owner.get()).data()).toEqual(owner);
  }, 45000);

  it("discovers and places a nonmember sheet, starts its turn, and applies scoped Defend", async () => {
    const fixture = await scenario("placement-owner", false, false);
    expect(await fixture.visible()).toMatchObject({ sheets: [{ characterId: fixture.characterId }] });
    expect(await fixture.scoped()).toEqual({ participantId: null });
    await fixture.place("guest", 403);
    expect((await fixture.encounter.get()).data()).toEqual(fixture.before);

    const sheetBefore = (await fixture.sheet.get()).data();
    await fixture.place("keeper", 200);
    expect((await fixture.encounter.get()).data()).toMatchObject({
      participantUserIds: ["guest"], version: 2,
      state: { participants: { [fixture.participantId]: {
        characterId: fixture.characterId, userId: "placement-owner", position: { x: 10, y: 0 },
      } } },
    });
    await fixture.start();
    const started = (await fixture.encounter.get()).data();
    expect(started).toMatchObject({
      participantUserIds: ["guest"], version: 3,
      state: { started: true, activeParticipantId: fixture.participantId },
    });
    expect(await fixture.scoped(3)).toEqual({ participantId: fixture.participantId });
    await fixture.defend("keeper", 200, 3);
    expect((await fixture.encounter.get()).data()).toMatchObject({
      participantUserIds: ["guest"], version: 4,
      state: { participants: { [fixture.participantId]: { defending: true } } },
    });
    expect((await fixture.sheet.get()).data()).toEqual(sheetBefore);
  }, 45000);

  it("stops offering or applying a scoped action when the placed source becomes hidden or frozen", async () => {
    const fixture = await scenario("other-admin");
    expect(await fixture.scoped()).toEqual({ participantId: fixture.participantId });

    await fixture.sheet.update({ adminHidden: true });
    expect(await fixture.visible()).toEqual({ sheets: [] });
    expect(await fixture.scoped()).toEqual({ participantId: null });
    const hidden = await fixture.defend("keeper", 403);
    expect(Object.keys(hidden)).toEqual(["message"]);
    expect((await fixture.encounter.get()).data()).toEqual(fixture.before);

    await fixture.sheet.update({ adminHidden: false });
    await fixture.owner.update({ disabled: true });
    expect(await fixture.scoped()).toEqual({ participantId: null });
    expect(await fixture.defend("keeper", 403)).toEqual(hidden);
    expect((await fixture.encounter.get()).data()).toEqual(fixture.before);
  }, 45000);

  it.each(["keeper", "guest"] as const)(
    "preserves the ordinary owner path for %s",
    async (owner) => {
      const fixture = await scenario(owner, owner === "keeper");
      await fixture.defend(owner, 200);
      expect((await fixture.encounter.get()).data()).toMatchObject({
        version: 2, state: { participants: { [fixture.participantId]: { defending: true } } },
      });
    }, 30000,
  );
});
