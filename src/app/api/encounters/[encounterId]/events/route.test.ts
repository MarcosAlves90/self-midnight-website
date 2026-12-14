import { getEnhancedTraitRank, setEnhancedTraitSources } from "@/modules/power-uses/domain/enhanced-trait-session";
import { TabletopError } from "@/services/repository/tabletop-roster";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { disarmCharacter, disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import {
  resistanceCommand,
  resistanceFixture,
  resistanceCharacter,
} from "@/modules/encounter-session-state/application/extra-effort-resistance.fixture";
import { createEntrancedVehicleFixture } from "@/test/fixtures/entranced-encounter";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";
import { POST as attack } from "../damage/route";
import { EFFECTS } from "@/lib/powers/effects";
import {
  mapStoredEncounter,
  serializeEncounter,
} from "../../encounter-document";
import {
  applyEncounterEvent,
  createCharacterEncounterParticipantId,
  createEncounterState,
  startEncounterStateWithInitiative,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { createEncounterDocument } from "@/services/repository/encounter-repo";
import { endTabletopCombat } from "@/services/repository/tabletop-roster";

const adminFirestore = vi.hoisted(() => {
  let storedDocument: Record<string, unknown> = {};
  let identity = { uid: "owner-1", admin: false };
  const reference = { id: "encounter-1", collection: (name: string) => ({
    doc: (id: string) => ({ id, path: name + "/" + id }),
  }) };
  const characterDocuments = new Map<string, Record<string, unknown>>();
  const erasureLocks = new Map<string, Record<string, unknown>>();
  const transactionGet = vi.fn(async (ref: { id: string; path?: string }) => {
    const data = ref.path?.startsWith("privateAccountErasureLocks/")
      ? erasureLocks.get(ref.id)
      : ref.path
        ? characterDocuments.get(ref.path)
        : storedDocument;
    return { id: ref.id, exists: data !== undefined, data: () => data };
  });
  const transactionUpdate = vi.fn();
  const transactionSet = vi.fn((doc: {path: string}, value: Record<string, unknown>) => { characterDocuments.set(doc.path, value); });
  const transactionDelete = vi.fn((doc: {path: string}) => { characterDocuments.delete(doc.path); });
  const runTransaction = vi.fn(
    async (callback: (transaction: unknown) => unknown) =>
      callback({ get: transactionGet, update: transactionUpdate, set: transactionSet, delete: transactionDelete }),
  );
  const collection = vi.fn((name: string) => ({
    doc: vi.fn((id: string) => {
      if (name === "encounters") return reference;
      if (name === "privateAccountErasureLocks")
        return { id, path: name + "/" + id };
      if (name !== "users") throw new Error("Unexpected top-level collection");
      return {
        collection: (subcollection: string) => ({
          doc: (characterId: string) => ({
            id: characterId,
            path: "users/" + id + "/" + subcollection + "/" + characterId,
          }),
        }),
      };
    }),
  }));
  const db = { collection, runTransaction };
  const getAdminDb = vi.fn(() => db);
  const verifyIdToken = vi.fn(async (_token: string) => identity);

  return {
    collection,
    db,
    getAdminDb,
    runTransaction,
    setIdentity(value: { uid: string; admin: boolean }) {
      identity = value;
    },
    setSheet(value?: Record<string, unknown>) {
      const key = "users/owner-1/characters/char-target";
      if (value) characterDocuments.set(key, value);
      else characterDocuments.delete(key);
    },
    setErasureLock(uid: string) {
      erasureLocks.set(uid, { jobId: "synthetic-erasure" });
    },
    setStoredDocument(value: Record<string, unknown>) {
      storedDocument = value;
    },
    setCharacterDocument(
      ownerId: string,
      characterId: string,
      value: Record<string, unknown>,
    ) {
      characterDocuments.set(
        "users/" + ownerId + "/characters/" + characterId,
        value,
      );
    },
    transactionGet,
    transactionUpdate,
    transactionSet,
    transactionDelete,
    verifyIdToken,
    reset() {
      storedDocument = {};
      characterDocuments.clear();
      erasureLocks.clear();
      identity = { uid: "owner-1", admin: false };
      collection.mockClear();
      getAdminDb.mockClear();
      runTransaction.mockClear();
      transactionGet.mockClear();
      transactionUpdate.mockClear();
      transactionSet.mockClear();
      transactionDelete.mockClear();
      verifyIdToken.mockClear();
    },
  };
});

vi.mock("@/lib/firebaseAdmin", () => ({
  getAdminDb: adminFirestore.getAdminDb,
  verifyIdToken: adminFirestore.verifyIdToken,
}));

const { captureArchive } = vi.hoisted(() => ({ captureArchive: vi.fn() }));
vi.mock("@/lib/encounter-archive/storage", () => ({
  captureEncounterArchiveOutcome: captureArchive,
  prepareEncounterArchiveCapture: vi.fn(async () => async () => undefined),
}));

const { resolveGmDefend } = vi.hoisted(() => ({ resolveGmDefend: vi.fn<typeof import("@/lib/tabletop-gm-active-sheet").resolveTabletopGmActiveSheet>(async () => null) }));
vi.mock("@/lib/tabletop-gm-active-sheet", async (original) => ({
  ...await original<typeof import("@/lib/tabletop-gm-active-sheet")>(),
  resolveTabletopGmActiveSheet: resolveGmDefend,
}));

const damageEligibility = vi.hoisted(() => ({ account: vi.fn(), sheet: vi.fn() }));
vi.mock("@/lib/tabletop-account-access", async (original) => ({
  ...await original<typeof import("@/lib/tabletop-account-access")>(),
  assertEligibleTabletopAccount: damageEligibility.account,
  readTabletopOwnedSheet: damageEligibility.sheet,
}));

const source = readFileSync(new URL("./route.ts", import.meta.url), "utf8");

beforeEach(() => {
  adminFirestore.reset();
  captureArchive.mockReset();
  resolveGmDefend.mockReset();
  resolveGmDefend.mockResolvedValue(null);
  damageEligibility.account.mockReset();
  damageEligibility.sheet.mockReset();
});

afterEach(() => vi.unstubAllEnvs());

describe("tabletop hosted turn ownership", () => {
  it("expires previously scheduled incoming-turn effects on tabletop restart", async () => {
    const uid = "owner-1", characterId = "restart-sheet";
    const participantId = createCharacterEncounterParticipantId(uid, characterId);
    const table = createEncounterDocument({ title: "Restart", tabletop: true,
      participants: [{ participantId, userId: uid, characterId, label: "Hero", initiative: 10 }],
    }, "encounter-1", "host");
    const state = startEncounterStateWithInitiative(table.state, () => 10).state;
    const long = { id: "real-injury", participantId, conditionId: "dazed", label: "Injury", components: ["dazed"], source: "damage" };
    const teleport = { ...long, id: "transit", source: "extended-teleport" };
    const session = [long, teleport].reduce((prev, condition) =>
      applySessionEvent(prev, { type: "apply-condition", condition }).state, table.session!);
    const stopped = endTabletopCombat({ ...table, state, session: { ...session, fortuneScene: {
      inspirations: [{ actorId: participantId, allyIds: [], rank: 2, active: true }],
      extraordinaryDamageBonus: [{ actorId: participantId, round: state.round, count: 1 }],
      beginnersLuck: [{ participantId, skillId: "technology" }],
    } } }, { type: "end-combat", expectedVersion: table.version });
    adminFirestore.setStoredDocument({ ...stopped });
    adminFirestore.setIdentity({ uid: "another-site-admin", admin: true });
    const response = await POST(new Request("http://test.invalid/events", {
      method: "POST", headers: { Authorization: "Bearer synthetic-restart", "Content-Type": "application/json" },
      body: JSON.stringify({ event: { type: "start-encounter", combatantIds: [participantId] } }),
    }), { params: Promise.resolve({ encounterId: table.id }) });
    expect(response.status).toBe(200);
    const persisted = adminFirestore.transactionUpdate.mock.calls[0]?.[1];
    expect(persisted.session.participants[participantId].conditions).toEqual([long]);
    expect(persisted.session.fortuneScene).toMatchObject({
      inspirations: [expect.objectContaining({ active: false })], extraordinaryDamageBonus: [],
      beginnersLuck: [{ participantId, skillId: "technology" }],
    });
  });

  it("requires both actor and target eligibility before a scoped Feint consumes a turn action", async () => {
    const actorId = createCharacterEncounterParticipantId("guest-1", "their-sheet");
    const targetId = createCharacterEncounterParticipantId("guest-2", "defender-sheet");
    const table = createEncounterDocument({ title: "Feint", tabletop: true, participants: [
      { participantId: actorId, userId: "guest-1", characterId: "their-sheet", label: "Guest", initiative: 20 },
      { participantId: targetId, userId: "guest-2", characterId: "defender-sheet", label: "Opponent", initiative: 10 },
    ] }, "encounter-1", "table-host");
    const state = applyEncounterEvent(table.state, { type: "start-encounter" }).state;
    adminFirestore.setStoredDocument({ ...table, participantUserIds: [], state });
    adminFirestore.setIdentity({ uid: "site-gm", admin: true });
    const send = () => POST(new Request("http://test.invalid/events", {
      method: "POST", headers: { Authorization: "Bearer synthetic-tabletop", "Content-Type": "application/json" },
      body: JSON.stringify({ event: { type: "feint", actorId, targetId, method: "deception", expectedVersion: table.version } }),
    }), { params: Promise.resolve({ encounterId: table.id }) });
    expect((await send()).status).toBe(403);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
    resolveGmDefend.mockResolvedValue(actorId);
    damageEligibility.account.mockResolvedValue({});
    const sheet = (id: string, uid: string) => ({ id, exists: true,
      data: () => ({ ...resistanceCharacter(), id, userId: uid }) });
    const reads = (hide: boolean) => damageEligibility.sheet.mockImplementation(async (_db, _tx, uid, id) => {
      if (hide && uid === "guest-2") throw new TabletopError(404, "Ficha não encontrada.");
      return sheet(id, uid);
    });
    reads(true);
    expect((await send()).status).toBe(403);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
    reads(false);
    const response = await send();
    expect(response.status, await response.clone().text()).toBe(200);
    expect(adminFirestore.transactionUpdate.mock.calls[0]?.[1].state.lastFeint).toMatchObject({ actorId, targetId });
    expect(adminFirestore.transactionUpdate.mock.calls[0]?.[1].state.actionsByParticipant[actorId].standard).toBe(0);
  });

  it("retires a delegated prepared maneuver without resolving it when its sheet loses visibility", async () => {
    const actorId = createCharacterEncounterParticipantId("guest-1", "ready-sheet");
    const targetId = createCharacterEncounterParticipantId("guest-2", "next-sheet");
    const table = createEncounterDocument({ title: "Ready", tabletop: true, participants: [
      { participantId: actorId, userId: "guest-1", characterId: "ready-sheet", label: "Guest", initiative: 20 },
      { participantId: targetId, userId: "guest-2", characterId: "next-sheet", label: "Next", initiative: 10 },
    ] }, "encounter-1", "table-host");
    const state = applyEncounterEvent(table.state, { type: "start-encounter" }).state;
    adminFirestore.setStoredDocument({ ...table, participantUserIds: [], state });
    adminFirestore.setIdentity({ uid: "site-gm", admin: true });
    resolveGmDefend.mockResolvedValue(actorId);
    damageEligibility.account.mockImplementation(async (_db, _tx, uid) => ({ administrator: uid === "site-gm" }));
    damageEligibility.sheet.mockResolvedValue({ id: "ready-sheet", exists: true,
      data: () => ({ ...resistanceCharacter(), id: "ready-sheet", userId: "guest-1" }) });
    const send = (operation: object) => POST(new Request("http://test.invalid/events", {
      method: "POST", headers: { Authorization: "Bearer synthetic-ready", "Content-Type": "application/json" },
      body: JSON.stringify({ event: { type: "ready-maneuver", actorId, ...operation } }),
    }), { params: Promise.resolve({ encounterId: table.id }) });
    const declared = await send({ operation: "declare", actionKind: "standard", action: "Esperar",
      trigger: "Quando a cena mudar", expectedVersion: table.version });
    expect(declared.status, await declared.clone().text()).toBe(200);
    expect(adminFirestore.transactionSet).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      requestedBy: "site-gm", ownerId: "guest-1", sheetId: "ready-sheet",
    }));
    const prepared = adminFirestore.transactionUpdate.mock.calls[0][1];
    const next = { ...prepared.state, activeParticipantId: targetId };
    adminFirestore.setStoredDocument({ ...table, ...prepared, participantUserIds: [], state: next });
    damageEligibility.sheet.mockRejectedValue(new TabletopError(403, "Ficha indisponível."));
    const resolved = await send({ operation: "confirm-adjudicated", activeId: targetId,
      expectedVersion: prepared.version });
    expect(resolved.status, await resolved.clone().text()).toBe(200);
    const after = adminFirestore.transactionUpdate.mock.calls[1][1].state;
    expect(after.participants[actorId].readiedAction).toBeUndefined();
    expect(after.activeParticipantId).toBe(targetId);
    expect(after.lastReady).toBeUndefined();
    expect(adminFirestore.transactionDelete).toHaveBeenCalledTimes(1);
  });

  it("authorizes only the current eligible out-of-turn Redirect sheet and target", async () => {
    const fixture = disarmFixture();
    const victim = disarmCharacter("third", 0, 0);
    const state = {
      ...fixture.encounter,
      participants: { ...fixture.encounter.participants,
        third: { id: "third", userId: "third", characterId: victim.id, label: "Terceiro",
          initiative: 1, position: { x: 5, y: 5 } },
      },
      redirectAttackWindow: { attackerId: "actor", tricksterId: "holder", round: 1, allowedVersion: 4,
        damageRank: 5, attackModifier: 6, criticalThreatMinimum: 20, penetratingRank: 0, incurable: false,
        powerId: "test-damage", range: { range: "ranged", rank: 5 }, descriptors: [],
      },
    };
    const defender = { ...fixture.holder, advantages: [{ id: "redirect", advantageId: "redirecionar", ranks: 1 }] };
    const session = applySessionEvent(fixture.session, { type: "register-participant", participantId: "third", kind: "character" }).state;
    const table = { id: "encounter-1", title: "Redirect", tabletop: true, status: "active", version: 4,
      state, session, adminId: "host", participantUserIds: [], createdAt: new Date(0), updatedAt: new Date(0) };
    adminFirestore.setStoredDocument(table);
    adminFirestore.setIdentity({ uid: "site-gm", admin: true });
    damageEligibility.account.mockImplementation(async (_db, _tx, uid) => ({ administrator: uid === "site-gm" }));
    const sheets = { actor: fixture.actor, holder: defender, third: victim };
    const setVisibility = (hide: boolean) => damageEligibility.sheet.mockImplementation(async (_db, _tx, uid, id) => {
      if (hide && uid === "third") throw new TabletopError(404, "Ficha indisponível.");
      const sheet = sheets[uid as keyof typeof sheets];
      if (!sheet || sheet.id !== id) throw new TabletopError(404, "Ficha indisponível.");
      return { id: sheet.id, exists: true, data: () => sheet };
    });
    const send = (expectedVersion: number) => POST(new Request("http://test.invalid/events", {
      method: "POST", headers: { Authorization: "Bearer synthetic-redirect", "Content-Type": "application/json" },
      body: JSON.stringify({ event: { type: "redirect-attack", tricksterId: "holder", targetId: "third", expectedVersion } }),
    }), { params: Promise.resolve({ encounterId: table.id }) });
    setVisibility(true);
    expect((await send(4)).status).toBe(403);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
    setVisibility(false);
    expect((await send(3)).status).toBe(403);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
    const result = await send(4);
    expect(result.status, await result.clone().text()).toBe(200);
    const stored = adminFirestore.transactionUpdate.mock.calls[0]?.[1];
    expect(stored.state.lastRedirect).toMatchObject({ attackerId: "actor", tricksterId: "holder", targetId: "third" });
    expect(stored.state.actionsByParticipant).toEqual(state.actionsByParticipant);
  });

  it("accepts scoped active-sheet maneuvers only with the transaction's scoped approval for the active nonmember sheet", async () => {
    const participantId = createCharacterEncounterParticipantId("owner-1", "their-sheet");
    const table = createEncounterDocument({ title: "Shared table", tabletop: true, participants: [
      { participantId, userId: "owner-1", characterId: "their-sheet", label: "Guest", initiative: 10 },
    ] }, "encounter-1", "table-host");
    const state = applyEncounterEvent(table.state, { type: "start-encounter" }).state;
    adminFirestore.setStoredDocument({ ...table, participantUserIds: [], state });
    adminFirestore.setIdentity({ uid: "site-gm", admin: true });
    const send = (type: string) => POST(new Request("http://test.invalid/events", {
      method: "POST", headers: { Authorization: "Bearer synthetic-tabletop", "Content-Type": "application/json" },
      body: JSON.stringify({ event: { type, participantId, expectedVersion: table.version } }),
    }), { params: Promise.resolve({ encounterId: table.id }) });

    expect((await send("begin-defend")).status).toBe(403);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
    resolveGmDefend.mockResolvedValue(participantId);
    expect((await send("begin-aim")).status).toBe(200);
    expect(adminFirestore.transactionUpdate.mock.calls[0]?.[1].state.participants[participantId].aimManeuver)
      .toBeTruthy();
    expect((await send("begin-defend")).status).toBe(200);
    expect(resolveGmDefend).toHaveBeenLastCalledWith(
      adminFirestore.db, expect.anything(), expect.objectContaining({ id: table.id }),
      "site-gm", participantId, table.version,
    );
    expect(adminFirestore.transactionUpdate.mock.calls).toHaveLength(2);
    expect(adminFirestore.transactionUpdate.mock.calls[1]?.[1].state.participants[participantId].defending)
      .toBeTruthy();
  });

  it("keeps GM turn moderation separate from the guest's own actions", async () => {
    const guest = "owner-1";
    const host = "table-host";
    const participantId = createCharacterEncounterParticipantId(guest, "their-sheet");
    const npcId = createCharacterEncounterParticipantId(host, "npc-sheet");
    const table = createEncounterDocument({
      title: "Shared table",
      tabletop: true,
      participants: [
        { participantId, userId: guest, characterId: "their-sheet", label: "Guest", initiative: 10 },
        { participantId: npcId, userId: host, characterId: "npc-sheet", label: "Host", initiative: 5 },
      ],
    }, "encounter-1", host);
    const state = applyEncounterEvent(table.state, { type: "start-encounter" }).state;
    expect(state.activeParticipantId).toBe(participantId);
    const sendTurnEvent = (event: object) =>
      POST(new Request("http://test.invalid/events", {
        method: "POST",
        headers: { Authorization: "Bearer synthetic-tabletop", "Content-Type": "application/json" },
        body: JSON.stringify({ event }),
      }), { params: Promise.resolve({ encounterId: table.id }) });

    adminFirestore.setStoredDocument({ ...table, state });
    adminFirestore.setIdentity({ uid: host, admin: false });
    for (const type of ["begin-defend", "begin-aim", "maintain-aim"]) {
      const response = await sendTurnEvent({ type, participantId, expectedVersion: table.version });
      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toMatchObject({ message: expect.stringMatching(/titular/) });
    }
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();

    adminFirestore.setIdentity({ uid: guest, admin: false });
    // The hosted endpoint must authorize by the guest's account ID, not
    // by the opaque character-participant key.
    const guestAction = await sendTurnEvent({ type: "spend-action", participantId, actionType: "standard" });
    expect(guestAction.status).toBe(200);
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(1);

    adminFirestore.setIdentity({ uid: host, admin: false });
    expect((await sendTurnEvent({ type: "advance-turn" })).status).toBe(403);
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(1);
    adminFirestore.setIdentity({ uid: "another-site-admin", admin: true });
    expect((await sendTurnEvent({ type: "spend-action", participantId, actionType: "move" })).status).toBe(403);
    const advance = await sendTurnEvent({ type: "advance-turn" });
    expect(advance.status).toBe(200);
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(2);
  });
});

describe("tabletop owner's ordinary combat maneuvers", () => {
  const cases = [
    ["Aid", { type: "aid-maneuver", participantId: "actor", targetId: "holder", allyId: "ally", benefit: "attack", expectedVersion: 3 }],
    ["Trip", { type: "trip-maneuver", participantId: "actor", targetId: "holder", landing: { x: 0, y: 5 }, expectedVersion: 3 }],
    ["scene object", { type: "scene-object-attack", participantId: "actor", targetId: "holder", objectId: "object", mode: "improvised-close", baseDamageRank: 0, strengthBased: true, expectedVersion: 3 }],
    ["Disarm", { type: "disarm-unarmed", participantId: "actor", objectId: "object", heldConfirmed: true, catchOnSuccess: false, expectedVersion: 3 }],
  ] as const;
  const send = (event: object) => POST(new Request("http://test.invalid/events", {
    method: "POST", headers: { Authorization: "Bearer synthetic-tabletop", "Content-Type": "application/json" },
    body: JSON.stringify({ event }),
  }), { params: Promise.resolve({ encounterId: "encounter-1" }) });

  it.each(cases)("resolves %s for the guest owner, not the referee", async (name, event) => {
    const f = disarmFixture();
    let setup = createEncounterState("encounter-1");
    for (const participant of [
      f.encounter.participants.actor,
      { ...f.encounter.participants.holder, position: { x: 5, y: 0 } },
      { ...f.encounter.participants.object,
        heldByParticipantId: name === "scene object" ? "actor" : "holder" },
      { id: "ally", label: "Ally", userId: "gm", characterId: "char-ally", initiative: 5,
        position: { x: 5, y: 5 } },
    ]) {
      setup = applyEncounterEvent(setup, { type: "add-participant", participant }).state;
    }
    const state = applyEncounterEvent(setup, { type: "start-encounter" }).state;
    const withAlly = applySessionEvent(f.session, {
      type: "register-participant", participantId: "ally", kind: "character",
    }).state;
    const session = applySessionEvent(withAlly, {
      type: "register-participant", participantId: "object", kind: "object",
      objectProfile: { material: "wood", baseToughness: 3, thicknessRankAdjustment: 0 },
    }).state;
    adminFirestore.setStoredDocument({
      tabletop: true, state, session, adminId: "gm", version: 3, status: "active",
      participantUserIds: ["actor", "holder", "gm"], createdAt: new Date(0), updatedAt: new Date(0),
    });
    adminFirestore.setCharacterDocument("actor", "char-actor", { ...f.actor });
    adminFirestore.setCharacterDocument("holder", "char-holder", { ...f.holder });
    const dice = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      adminFirestore.setIdentity({ uid: "gm", admin: false });
      expect((await send(event)).status).toBe(403);
      adminFirestore.setIdentity({ uid: "actor", admin: false });
      if (event.type === "trip-maneuver") {
        expect((await send({ ...event, defenderSkill: "acrobatics" })).status).toBe(403);
        expect((await send({ ...event, counterLanding: { x: 5, y: 5 } })).status).toBe(403);
      }
      if (event.type === "scene-object-attack") {
        expect((await send({ ...event, baseDamageRank: 2 })).status).toBe(403);
        expect((await send({ ...event, strengthBased: false })).status).toBe(403);
      }
      expect(dice).not.toHaveBeenCalled();
      expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();

      const accepted = await send(event);
      expect(accepted.status, await accepted.text()).toBe(200);
      expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(1);
      expect(adminFirestore.transactionUpdate.mock.calls[0]?.[1]).toMatchObject({
        version: 4, state: { actionsByParticipant: { actor: { standard: 0 } } },
      });
      {
        const ownerResult = adminFirestore.transactionUpdate.mock.calls[0]?.[1];
        adminFirestore.transactionUpdate.mockClear();
        dice.mockClear();
        adminFirestore.setStoredDocument({
          tabletop: true, state, session, adminId: "gm", version: 3, status: "active",
          participantUserIds: ["holder", "gm"], createdAt: new Date(0), updatedAt: new Date(0),
        });
        adminFirestore.setIdentity({ uid: "site-gm", admin: true });
        damageEligibility.account.mockImplementation(async (_db, _tx, uid) => ({ administrator: uid === "site-gm" }));
        const sheets = { actor: f.actor, holder: f.holder, gm: disarmCharacter("ally", 0, 0) };
        damageEligibility.sheet.mockImplementation(async (_db, _tx, uid, id) => {
          const sheet = sheets[uid as keyof typeof sheets];
          if (!sheet || (uid === "gm" ? id !== "char-ally" : sheet.id !== id))
            throw new TabletopError(404, "Ficha indisponível.");
          return { id, exists: true, data: () => ({ ...sheet, id }) };
        });
        resolveGmDefend.mockResolvedValue(null);
        expect((await send(event)).status).toBe(403);
        expect(dice).not.toHaveBeenCalled();
        expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();

        resolveGmDefend.mockResolvedValue("actor");
        if (event.type === "trip-maneuver")
          expect((await send({ ...event, defenderSkill: "acrobatics" })).status).toBe(403);
        if (event.type === "scene-object-attack")
          expect((await send({ ...event, baseDamageRank: 2 })).status).toBe(403);
        expect(dice).not.toHaveBeenCalled();
        expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
        const delegated = await send(event);
        expect(delegated.status, await delegated.clone().text()).toBe(200);
        expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(1);
        const delegatedResult = adminFirestore.transactionUpdate.mock.calls[0]?.[1];
        expect(delegatedResult.state.actionsByParticipant).toEqual(ownerResult.state.actionsByParticipant);
        expect(delegatedResult.state.participants.actor).toEqual(ownerResult.state.participants.actor);
      }
    } finally { dice.mockRestore(); }
  });
});

describe("persisted erasure locks during encounter mutations", () => {
  it.each(["owner-1", "caster-1"])(
    "rejects writes if %s has an accepted lock while new acceptance is off",
    async (uid) => {
      vi.stubEnv("MIDNIGHT_ACCOUNT_ERASURE_ENABLED", "false");
      adminFirestore.setStoredDocument({ ...resistanceFixture() });
      adminFirestore.setSheet({ ...resistanceCharacter(2) });
      adminFirestore.setErasureLock(uid);
      const response = await POST(
        new Request("http://test.invalid/events", {
          method: "POST",
          headers: { Authorization: "Bearer synthetic-fixture" },
          body: JSON.stringify({ event: resistanceCommand }),
        }),
        { params: Promise.resolve({ encounterId: "encounter-1" }) },
      );
      expect(response.ok).toBe(false);
      expect(adminFirestore.transactionGet).toHaveBeenCalledWith({
        id: uid,
        path: "privateAccountErasureLocks/" + uid,
      });
      expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
      expect(captureArchive).not.toHaveBeenCalled();
    },
  );
});

describe("Extra Effort and Drop Prone command compatibility", () => {
  it("rejects an outsider and duplicate effort without a write, and still executes Drop Prone", async () => {
    const participantId = createCharacterEncounterParticipantId(
      "owner-1",
      "hero-1",
    );
    const seed = applyEncounterEvent(createEncounterState("encounter-1"), {
      type: "add-participant",
      participant: {
        id: participantId,
        userId: "owner-1",
        characterId: "hero-1",
        label: "Hero",
        initiative: 10,
      },
    }).state;
    const state = startEncounterStateWithInitiative(seed, () => 10).state;
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId,
      kind: "character",
    }).state;
    const initial = {
      adminId: "admin-1",
      title: "Compatibilidade",
      participantUserIds: ["owner-1"],
      state,
      session,
      status: "active",
      version: 7,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const call = (event: object) =>
      POST(
        new Request("http://localhost/api/encounters/encounter-1/events", {
          method: "POST",
          headers: {
            Authorization: "Bearer id-token",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ event }),
        }),
        { params: Promise.resolve({ encounterId: "encounter-1" }) },
      );
    const effort = {
      type: "use-extra-effort-action",
      participantId,
      round: state.round,
    };
    const drop = { type: "drop-prone", participantId };
    adminFirestore.setStoredDocument(initial);
    adminFirestore.setIdentity({ uid: "outsider", admin: false });
    expect((await call(effort)).status).toBe(403);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();

    adminFirestore.setIdentity({ uid: "owner-1", admin: false });
    expect(
      (await call({ ...effort, targetParticipantId: participantId })).status,
    ).toBe(400);
    expect((await call({ ...drop, round: state.round })).status).toBe(400);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();

    const response = await call(effort);
    expect(response.status).toBe(200);
    const { encounter } = await response.json();
    expect(encounter.version).toBe(8);
    expect(encounter.state.actionsByParticipant[participantId]).not.toEqual(
      state.actionsByParticipant[participantId],
    );
    expect(
      encounter.session.participants[participantId].extraEffort,
    ).not.toEqual(session.participants[participantId].extraEffort);
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledOnce();
    expect(captureArchive).toHaveBeenCalledWith(
      adminFirestore.db,
      expect.objectContaining({ update: adminFirestore.transactionUpdate }),
      expect.objectContaining({ version: 7 }),
      expect.objectContaining({ version: 8, state: encounter.state }),
      "owner-1",
      "use-extra-effort-action",
    );
    expect(captureArchive.mock.invocationCallOrder[0]).toBeLessThan(
      adminFirestore.transactionUpdate.mock.invocationCallOrder[0],
    );
    adminFirestore.setStoredDocument(encounter);

    expect((await call(effort)).status).toBe(409);
    expect(captureArchive).toHaveBeenCalledTimes(1);
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledOnce();

    const dropped = await call(drop);
    expect(dropped.status).toBe(200);
    const result = (await dropped.json()).encounter;
    expect(result.version).toBe(9);
    expect(result.session.participants[participantId].conditions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ conditionId: "prone" }),
      ]),
    );
    expect(result.session.participants[participantId].extraEffort).toEqual(
      encounter.session.participants[participantId].extraEffort,
    );
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(2);
    expect(captureArchive.mock.calls.map((args) => args[5])).toEqual([
      "use-extra-effort-action",
      "drop-prone",
    ]);
  });
});

describe("direct encounter actions while Entranced", () => {
  it.each(["transe", "entranced"])(
    "blocks %s, then allows the same actions after the GM breaks trance",
    async (conditionId) => {
      const { document, participantId, spend, drive, place, breakTrance } =
        createEntrancedVehicleFixture(conditionId);
      let stored = { ...document };
      adminFirestore.setStoredDocument(stored);
      const post = (event: unknown) =>
        POST(
          new Request("http://localhost/api/encounters/encounter-1/events", {
            method: "POST",
            headers: {
              Authorization: "Bearer token",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ event }),
          }),
          { params: Promise.resolve({ encounterId: document.id }) },
        );
      const commit = async (event: unknown) => {
        adminFirestore.transactionUpdate.mockClear();
        const response = await post(event);
        expect(response.status).toBe(200);
        expect(adminFirestore.transactionUpdate).toHaveBeenCalledOnce();
        const patch = adminFirestore.transactionUpdate.mock.calls[0]![1];
        stored = { ...stored, ...patch };
        adminFirestore.setStoredDocument(stored);
      };

      for (const event of [spend, drive]) {
        const rejected = await post(event);
        expect(rejected.status).toBe(400);
        expect((await rejected.json()).message).toMatch(
          /cannot take any action/,
        );
      }
      expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
      expect(stored.version).toBe(document.version);
      expect(stored.state.actionsByParticipant).toEqual(
        document.state.actionsByParticipant,
      );
      expect(stored.state.participants[participantId].position).toEqual({
        x: 0,
        y: 0,
      });

      adminFirestore.setIdentity({ uid: "admin-1", admin: true });
      await commit(place);
      await commit({ type: "advance-turn" });
      expect(stored.state.participants[participantId].position).toEqual(
        place.position,
      );
      expect(
        stored.session.participants[participantId].conditions,
      ).toHaveLength(1);
      await commit(breakTrance);
      expect(
        stored.session.participants[participantId].conditions,
      ).toHaveLength(0);

      adminFirestore.setIdentity({ uid: participantId, admin: false });
      await commit(spend);
      await commit(drive);
      expect(stored.state.participants[participantId].position).toEqual(
        drive.position,
      );
      expect(stored.state.actionsByParticipant[participantId]).toMatchObject({
        standard: 0,
        move: 0,
      });
    },
  );
});

describe("encounter Construct commands", () => {
  it("keeps Construct damage, regeneration and repair across turn advancement and reopening", async () => {
    let state = applyEncounterEvent(createEncounterState("encounter-1"), {
      type: "add-participant",
      participant: {
        id: "construct",
        userId: "admin-1",
        characterId: "robot",
        label: "Construct",
        initiative: 10,
      },
    }).state;
    state = applyEncounterEvent(state, { type: "start-encounter" }).state;
    let session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "construct",
      kind: "character",
      noStamina: true,
      absentAbilities: ["VIG", "INT", "PRE"],
      regeneration: {
        powerId: "self-repair",
        effectId: "regeneration",
        rank: 10,
        persistent: false,
      },
    }).state;
    session = applySessionEvent(session, {
      type: "record-damage",
      participantId: "construct",
      amount: 1,
    }).state;
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        participantId: "construct",
        id: "damage-condition",
        conditionId: "abatido",
        label: "Abatido",
        components: ["condition"],
        source: "damage-resistance",
      },
    }).state;
    session = applySessionEvent(session, {
      type: "apply-temporary-modifier",
      modifier: {
        participantId: "construct",
        id: "damage-penalty",
        label: "Damage penalty",
        value: -1,
        appliesTo: ["salvamento"],
        source: "damage-resistance",
      },
    }).state;
    let stored: Record<string, unknown> = {
      adminId: "admin-1",
      title: "Construct history",
      status: "active",
      participantUserIds: ["admin-1"],
      version: 1,
      createdAt: new Date("2026-11-26T00:00:00Z"),
      updatedAt: new Date("2026-11-26T00:00:00Z"),
      state,
      session,
    };
    adminFirestore.setIdentity({ uid: "admin-1", admin: true });
    async function persist(event: Record<string, unknown>) {
      adminFirestore.setStoredDocument(stored);
      const response = await POST(
        new Request("http://localhost/api/encounters/encounter-1/events", {
          method: "POST",
          headers: {
            Authorization: "Bearer test",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ event }),
        }),
        { params: Promise.resolve({ encounterId: "encounter-1" }) },
      );
      expect(response.status).toBe(200);
      stored = JSON.parse(
        JSON.stringify({
          ...stored,
          ...adminFirestore.transactionUpdate.mock.lastCall?.[1],
        }),
      );
      return mapStoredEncounter("encounter-1", stored);
    }
    const advanced = await persist({ type: "advance-turn" });
    expect(advanced.state.round).toBe(state.round + 1);
    expect(advanced.session?.constructDamageHistory?.slice(0, -1)).toEqual(
      session.constructDamageHistory,
    );
    expect(advanced.session?.constructDamageHistory?.at(-1)).toMatchObject({
      kind: "regeneration",
      historicalDamage: 1,
      conditions: ["Abatido"],
      toughnessPenalty: 0,
    });
    const reopened = await persist({
      type: "repair-construct",
      expectedVersion: advanced.version,
      participantId: "construct",
      check: { skillId: "TECNOLOGIA", outcome: "success" },
      source: "technology-check",
    });
    expect(reopened.session?.constructDamageHistory?.slice(0, -1)).toEqual(
      advanced.session?.constructDamageHistory,
    );
    expect(reopened.session?.constructDamageHistory?.at(-1)).toMatchObject({
      kind: "repair",
      historicalDamage: 1,
      conditions: [],
      toughnessPenalty: 0,
    });
  });

  it("takes authority from verified accounts and spends the stored controller's move in the write", async () => {
    let state = createEncounterState("encounter-1");
    for (const [id, userId, initiative] of [
      ["controller", "owner-1", 10],
      ["construct", "admin-1", 0],
    ] as const) {
      state = applyEncounterEvent(state, {
        type: "add-participant",
        participant: {
          id,
          userId,
          label: id,
          characterId: id + "-sheet",
          initiative,
        },
      }).state;
    }
    state = applyEncounterEvent(state, { type: "start-encounter" }).state;
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "construct",
      kind: "character",
      noStamina: true,
      absentAbilities: ["VIG", "INT", "PRE"],
    }).state;
    const document = {
      adminId: "admin-1",
      title: "Encounter",
      status: "active",
      participantUserIds: ["owner-1", "admin-1"],
      version: 1,
      createdAt: new Date("2026-11-26T00:00:00Z"),
      updatedAt: new Date("2026-11-26T00:00:00Z"),
      state,
      session,
    };
    adminFirestore.setStoredDocument(document);
    const post = (event: Record<string, unknown>) =>
      POST(
        new Request("http://localhost/api/encounters/encounter-1/events", {
          method: "POST",
          headers: {
            Authorization: "Bearer test",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ event }),
        }),
        { params: Promise.resolve({ encounterId: "encounter-1" }) },
      );
    const appoint = {
      type: "set-construct-authority",
      expectedVersion: 1,
      participantId: "construct",
      ownerParticipantId: "controller",
    };
    expect((await post(appoint)).status).toBe(403);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
    adminFirestore.setIdentity({ uid: "admin-1", admin: true });
    expect((await post(appoint)).status).toBe(200);
    const persistedAuthority =
      adminFirestore.transactionUpdate.mock.lastCall?.[1];
    adminFirestore.setStoredDocument({ ...document, ...persistedAuthority });
    adminFirestore.setIdentity({ uid: "owner-1", admin: false });
    const order = {
      type: "issue-construct-order",
      expectedVersion: 2,
      participantId: "construct",
      text: "Fique de guarda.",
    };
    expect((await post({ ...order, actorUserId: "admin-1" })).status).toBe(400);
    const result = await post(order);
    expect(result.status).toBe(200);
    expect(captureArchive.mock.calls.map((args) => args.slice(4))).toEqual([
      ["admin-1", "set-construct-authority"],
      ["owner-1", "issue-construct-order"],
    ]);
    expect(adminFirestore.transactionUpdate.mock.lastCall?.[1]).toMatchObject({
      version: 3,
      state: {
        actionsByParticipant: { controller: { move: 0 } },
        constructAuthorityById: {
          construct: {
            lastOrder: { text: "Fique de guarda.", issuedBy: "controller" },
          },
        },
      },
    });
  });
});

describe("encounter event Cloud advancement", () => {
  it("allows one in-encounter Hero Point recovery for an eligible selected sheet only", async () => {
    const id = createCharacterEncounterParticipantId("guest-owner", "guest-sheet");
    const table = createEncounterDocument({ title: "Recuperação", tabletop: true, participants: [
      { participantId: id, userId: "guest-owner", characterId: "guest-sheet", label: "Convidado", initiative: 10 },
    ] }, "encounter-1", "host");
    const state = applyEncounterEvent(table.state, { type: "start-encounter" }).state;
    const session = applySessionEvent(table.session!, { type: "apply-condition", condition: {
      id: "fatigue-from-test", participantId: id, conditionId: "fatigued", label: "Fatigado",
      components: ["fatigued"],
    } }).state;
    adminFirestore.setStoredDocument({ ...table, state, session, participantUserIds: [] });
    adminFirestore.setIdentity({ uid: "site-gm", admin: true });
    damageEligibility.account.mockImplementation(async (_db, _tx, uid) => ({ administrator: uid === "site-gm" }));
    damageEligibility.sheet.mockImplementation(async (_db, _tx, uid, sheetId) => {
      if (uid !== "guest-owner" || sheetId !== "guest-sheet")
        throw new TabletopError(404, "Ficha indisponível.");
      return { id: sheetId, exists: true, data: () => ({ userId: uid }) };
    });
    const action = { type: "recover-hero-point", participantId: id, conditionInstanceId: "fatigue-from-test",
      expectedVersion: table.version };
    const send = (event: typeof action) => POST(new Request("http://test.invalid/events", {
      method: "POST", headers: { Authorization: "Bearer test", "Content-Type": "application/json" },
      body: JSON.stringify({ event }),
    }), { params: Promise.resolve({ encounterId: table.id }) });
    expect((await send({ ...action, expectedVersion: table.version + 1 })).status).toBe(403);
    expect((await send({ ...action, conditionInstanceId: "another-condition" })).status).toBe(403);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
    const response = await send(action);
    expect(response.status, await response.clone().text()).toBe(200);
    const patch = adminFirestore.transactionUpdate.mock.calls[0]?.[1];
    expect(patch.session.participants[id].heroPoints).toBe(session.participants[id].heroPoints - 1);
    expect(patch.session.participants[id].conditions).toEqual([]);
    expect(patch.state.actionsByParticipant).toEqual(state.actionsByParticipant);
    expect(patch).not.toHaveProperty("participantUserIds");
  });
  it("scopes the out-of-turn fatigue choice to the eligible sheet with a pending in-encounter choice", async () => {
    const actorId = createCharacterEncounterParticipantId("actor-owner", "actor-sheet");
    const subjectId = createCharacterEncounterParticipantId("guest-owner", "guest-sheet");
    const table = createEncounterDocument({ title: "Fadiga", tabletop: true, participants: [
      { participantId: actorId, userId: "actor-owner", characterId: "actor-sheet", label: "Ativo", initiative: 20 },
      { participantId: subjectId, userId: "guest-owner", characterId: "guest-sheet", label: "Convidado", initiative: 1 },
    ] }, "encounter-1", "host");
    const state = applyEncounterEvent(table.state, { type: "start-encounter" }).state;
    expect(state.activeParticipantId).toBe(actorId);
    const session = table.session!;
    const character = session.participants[subjectId];
    const initial = { ...table, state, participantUserIds: ["actor-owner"], session: { ...session,
      participants: { ...session.participants, [subjectId]: {
        ...character, heroPoints: 1, extraEffort: { ...character.extraEffort, pendingFatigue: 1 },
      } },
    } };
    adminFirestore.setStoredDocument(initial);
    adminFirestore.setIdentity({ uid: "site-gm", admin: true });
    damageEligibility.account.mockImplementation(async (_db, _tx, uid) => ({ administrator: uid === "site-gm" }));
    const select = (visible: boolean) => damageEligibility.sheet.mockImplementation(async (_db, _tx, userId, id) => {
      if (!visible || userId !== "guest-owner" || id !== "guest-sheet")
        throw new TabletopError(404, "Ficha indisponível.");
      return { id, exists: true, data: () => ({ userId }) };
    });
    const command = { type: "set-extra-effort-fatigue-recovery", participantId: subjectId,
      enabled: true, expectedVersion: table.version };
    const send = (event: typeof command) => POST(new Request("http://test.invalid/events", {
      method: "POST", headers: { Authorization: "Bearer fatigue-test", "Content-Type": "application/json" },
      body: JSON.stringify({ event }),
    }), { params: Promise.resolve({ encounterId: table.id }) });
    select(false);
    expect((await send(command)).status).toBe(403);
    select(true);
    expect((await send({ ...command, expectedVersion: table.version + 1 })).status).toBe(403);
    expect((await send({ ...command, participantId: actorId })).status).toBe(403);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
    const saved = await send(command);
    expect(saved.status, await saved.clone().text()).toBe(200);
    const patch = adminFirestore.transactionUpdate.mock.calls[0]?.[1];
    expect(patch.session.participants[subjectId]).toMatchObject({
      heroPoints: 1, extraEffort: { pendingFatigue: 1, useHeroPointForFatigue: true },
    });
    expect(patch).not.toHaveProperty("participantUserIds");
    adminFirestore.setStoredDocument({ ...initial, ...patch });
    expect((await send({ ...command, expectedVersion: table.version + 1, enabled: false })).status).toBe(200);
    expect(adminFirestore.transactionUpdate.mock.calls[1]?.[1].session.participants[subjectId]
      .extraEffort.useHeroPointForFatigue).not.toBe(true);
  });
  it("uses versioned posture actions for the active visible nonmember sheet without changing ownership", async () => {
    const participantId = createCharacterEncounterParticipantId("owner-1", "hero-1");
    const table = createEncounterDocument({ title: "Postura", tabletop: true, participants: [
      { participantId, userId: "owner-1", characterId: "hero-1", label: "Hero", initiative: 10 },
    ] }, "encounter-1", "host");
    const state = applyEncounterEvent(table.state, { type: "start-encounter" }).state;
    const fixture = { ...table, state, participantUserIds: [] };
    adminFirestore.setStoredDocument(fixture);
    adminFirestore.setIdentity({ uid: "site-gm", admin: true });
    const post = (event: object) => POST(new Request("http://test.invalid/events", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer test-posture" },
      body: JSON.stringify({ event }),
    }), { params: Promise.resolve({ encounterId: table.id }) });
    const version = table.version;
    const drop = { type: "drop-prone", participantId, expectedVersion: version };
    resolveGmDefend.mockResolvedValue(null);
    expect((await post(drop)).status).toBe(403);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
    resolveGmDefend.mockImplementation(async (_db, _tx, current, _uid, id, requested) =>
      current.version === requested && current.state.activeParticipantId === id ? id : null);
    const result = await post(drop);
    expect(result.status, await result.clone().text()).toBe(200);
    const dropped = adminFirestore.transactionUpdate.mock.calls[0]?.[1];
    expect(dropped.state.actionsByParticipant).toEqual(state.actionsByParticipant);
    expect(dropped.state.participants[participantId].userId).toBe("owner-1");
    expect(dropped.session.participants[participantId].conditions).toMatchObject([{ conditionId: "prone" }]);
    adminFirestore.setStoredDocument({ ...fixture, ...dropped });
    const stand = { type: "stand-up", participantId, method: "move" };
    expect((await post({ ...stand, expectedVersion: version })).status).toBe(403);
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(1);
    expect((await post({ ...stand, expectedVersion: version + 1 })).status).toBe(200);
    const stood = adminFirestore.transactionUpdate.mock.calls[1]?.[1];
    expect(stood.state.actionsByParticipant[participantId].move).toBe(0);
    expect(stood.session.participants[participantId].conditions).toEqual([]);
    expect(stood).not.toHaveProperty("participantUserIds");
    adminFirestore.setStoredDocument({ ...fixture, ...stood });
    const spent = { type: "spend-action", participantId, actionType: "standard", expectedVersion: version + 2 };
    expect((await post({ ...spent, reactionTrigger: "synthetic" })).status).toBe(400);
    expect((await post(spent)).status).toBe(200);
    const afterSpend = adminFirestore.transactionUpdate.mock.calls[2]?.[1];
    expect(afterSpend.state.actionsByParticipant[participantId].standard).toBe(0);
    const afterSpendDocument = { ...fixture, ...stood, ...afterSpend };
    adminFirestore.setStoredDocument(afterSpendDocument);
    const extra = { type: "use-extra-effort-action", participantId, round: state.round,
      expectedVersion: version + 3 };
    expect((await post({ ...extra, expectedVersion: version + 2 })).status).toBe(403);
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(3);
    const applied = await post(extra);
    expect(applied.status, await applied.clone().text()).toBe(200);
    const afterExtra = adminFirestore.transactionUpdate.mock.calls[3]?.[1];
    expect(afterExtra.state.actionsByParticipant[participantId].standard).toBe(1);
    expect(afterExtra.session.participants[participantId].extraEffort)
      .not.toEqual(afterSpendDocument.session.participants[participantId].extraEffort);
    expect(afterExtra).not.toHaveProperty("participantUserIds");
  });

  it("validates Drop Prone and persists it through reopening until the owner stands", async () => {
    const participantId = createCharacterEncounterParticipantId(
      "owner-1",
      "hero-1",
    );
    const setup = applyEncounterEvent(createEncounterState("encounter-1"), {
      type: "add-participant",
      participant: {
        id: participantId,
        userId: "owner-1",
        characterId: "hero-1",
        label: "Hero",
        initiative: 10,
        position: { x: 2, y: 3 },
      },
    }).state;
    const state = startEncounterStateWithInitiative(setup, () => 10).state;
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId,
      kind: "character",
    }).state;
    const initial = {
      adminId: "admin-1",
      title: "Postura",
      participantUserIds: ["owner-1"],
      state,
      session,
      status: "active",
      version: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    adminFirestore.setStoredDocument(initial);
    const drop = { type: "drop-prone", participantId };
    const post = (event: Record<string, unknown>, authenticated = true) =>
      POST(
        new Request("http://localhost/api/encounters/encounter-1/events", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(authenticated ? { Authorization: "Bearer token" } : {}),
          },
          body: JSON.stringify({ event }),
        }),
        { params: Promise.resolve({ encounterId: "encounter-1" }) },
      );

    expect((await post(drop, false)).status).toBe(401);
    expect((await post({ ...drop, duration: "permanent" })).status).toBe(400);
    adminFirestore.setIdentity({ uid: "another-admin", admin: true });
    expect((await post(drop)).status).toBe(403);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();

    adminFirestore.setIdentity({ uid: "owner-1", admin: false });
    expect((await post(drop)).status).toBe(200);
    const written = adminFirestore.transactionUpdate.mock
      .calls[0]?.[1] as Record<string, unknown>;
    expect(written).toMatchObject({
      version: 2,
      state: {
        actionsByParticipant: state.actionsByParticipant,
        initiativeOrder: [participantId],
      },
      session: {
        participants: {
          [participantId]: {
            conditions: [
              {
                conditionId: "prone",
                duration: { kind: "until-recovery" },
                source: "drop-prone",
              },
            ],
          },
        },
      },
    });
    adminFirestore.setStoredDocument({ ...initial, ...written });
    expect(
      mapStoredEncounter("encounter-1", { ...initial, ...written }).session
        ?.participants[participantId].conditions,
    ).toMatchObject([{ conditionId: "prone" }]);
    expect((await post(drop)).status).toBe(409);
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(1);
    adminFirestore.setIdentity({ uid: "admin-1", admin: true });
    expect((await post({ type: "advance-turn" })).status).toBe(200);
    adminFirestore.setIdentity({ uid: "owner-1", admin: false });
    const nextRound = adminFirestore.transactionUpdate.mock
      .calls[1]?.[1] as Record<string, unknown>;
    adminFirestore.setStoredDocument({ ...initial, ...nextRound });
    expect(
      mapStoredEncounter("encounter-1", { ...initial, ...nextRound }).session
        ?.participants[participantId].conditions,
    ).toMatchObject([{ conditionId: "prone" }]);
    expect(
      (await post({ type: "stand-up", participantId, method: "move" })).status,
    ).toBe(200);
    expect(adminFirestore.transactionUpdate.mock.calls[2]?.[1]).toMatchObject({
      state: { actionsByParticipant: { [participantId]: { move: 0 } } },
      session: { participants: { [participantId]: { conditions: [] } } },
    });
  });

  it("persists one Acrobatics stand-up roll and both encounter states atomically", async () => {
    const participantId = createCharacterEncounterParticipantId(
      "owner-1",
      "hero-1",
    );
    const setup = applyEncounterEvent(createEncounterState("encounter-1"), {
      type: "add-participant",
      participant: {
        id: participantId,
        userId: "owner-1",
        characterId: "hero-1",
        label: "Hero",
        initiative: 10,
        standUpProfile: { agility: 2, acrobatics: { ranks: 6 } },
      },
    }).state;
    const state = startEncounterStateWithInitiative(setup, () => 10).state;
    let session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId,
      kind: "character",
    }).state;
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "condition-prone",
        participantId,
        conditionId: "caido",
        label: "Caído",
        components: ["condition"],
      },
    }).state;
    const initial = {
      adminId: "admin-1",
      title: "Levantar-se",
      participantUserIds: ["owner-1"],
      state,
      session,
      status: "active",
      version: 1,
      createdAt: new Date("2026-09-29T12:00:00.000Z"),
      updatedAt: new Date("2026-09-29T12:00:00.000Z"),
    };
    adminFirestore.setStoredDocument(initial);

    const random = vi.spyOn(Math, "random").mockReturnValue(0.7);
    try {
      const response = await POST(
        new Request("http://localhost/api/encounters/encounter-1/events", {
          method: "POST",
          headers: {
            Authorization: "Bearer owner-token",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            event: { type: "stand-up", participantId, method: "acrobatics" },
          }),
        }),
        { params: Promise.resolve({ encounterId: "encounter-1" }) },
      );
      const body = await response.json();
      const write = adminFirestore.transactionUpdate.mock.calls[0]?.[1];

      expect(response.status).toBe(200);
      expect(random).toHaveBeenCalledOnce();
      expect(adminFirestore.runTransaction).toHaveBeenCalledOnce();
      expect(write).toMatchObject({
        state: {
          actionsByParticipant: { [participantId]: { move: 1 } },
        },
        session: {
          participants: { [participantId]: { conditions: [] } },
        },
        version: 2,
      });
      expect(write).not.toHaveProperty("standUpCheck");
      expect(body.standUpCheck).toMatchObject({
        outcome: "success",
        difficultyClass: 20,
        d20: 15,
        total: 23,
      });
      expect(body.encounter.standUpCheck).toBeUndefined();

      adminFirestore.transactionUpdate.mockClear();
      adminFirestore.setStoredDocument(initial);
      random.mockReturnValueOnce(0);
      const failedResponse = await POST(
        new Request("http://localhost/api/encounters/encounter-1/events", {
          method: "POST",
          headers: {
            Authorization: "Bearer owner-token",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            event: { type: "stand-up", participantId, method: "acrobatics" },
          }),
        }),
        { params: Promise.resolve({ encounterId: "encounter-1" }) },
      );
      const failedBody = await failedResponse.json();

      expect(failedResponse.status).toBe(200);
      expect(adminFirestore.runTransaction).toHaveBeenCalledTimes(2);
      expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
      expect(failedBody.encounter.version).toBe(initial.version);
      expect(failedBody.standUpCheck).toMatchObject({
        outcome: "failure",
        difficultyClass: 20,
        d20: 1,
        total: 9,
      });
    } finally {
      random.mockRestore();
    }
  });

  it("spends the owner's Hero Point and persists the election in the Firestore transaction", async () => {
    const participantId = createCharacterEncounterParticipantId(
      "owner-1",
      "hero-1",
    );
    const initial = createEncounterDocument(
      {
        title: "Tomar a Iniciativa",
        participants: [
          {
            userId: "owner-1",
            characterId: "hero-1",
            label: "Hero",
            initiative: 0,
            initiativeProfile: {
              id: participantId,
              agility: 2,
              dodge: 5,
              awareness: 2,
              improvedInitiativeRanks: 0,
            },
            canSeizeInitiative: true,
          },
        ],
      },
      "encounter-1",
      "admin-1",
      new Date("2026-09-29T12:00:00.000Z"),
    );
    adminFirestore.setStoredDocument({ ...initial });

    const response = await POST(
      new Request("http://localhost/api/encounters/encounter-1/events", {
        method: "POST",
        headers: {
          Authorization: "Bearer owner-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          event: { type: "seize-initiative", participantId },
        }),
      }),
      { params: Promise.resolve({ encounterId: "encounter-1" }) },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(adminFirestore.runTransaction).toHaveBeenCalledOnce();
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledOnce();
    expect(adminFirestore.transactionUpdate.mock.calls[0]?.[1]).toMatchObject({
      state: {
        participants: {
          [participantId]: { seizeInitiativeUsed: true },
        },
      },
      session: {
        participants: {
          [participantId]: { heroPoints: 0 },
        },
      },
      version: initial.version + 1,
    });
    expect(body).toMatchObject({
      encounter: {
        state: {
          participants: {
            [participantId]: { seizeInitiativeUsed: true },
          },
        },
        session: {
          participants: {
            [participantId]: { heroPoints: 0 },
          },
        },
      },
    });
  });

  it("passes server-owned Cloud schedules and deterministic linger rolls to turn advancement", () => {
    expect(source).toContain("cloudAreaSchedule");
    expect(source).toContain("rollCloudArea");
    expect(source).toContain("cloudAreaResolutions");
    expect(source).toContain("advanceEncounterTurn(");
  });

  it("keeps sensory blocker events inside the parsed server event boundary", () => {
    expect(source).toContain("parseEncounterEvent");
    expect(source).toContain("assertEncounterEventAuthorized");
    expect(source).toContain("applyEncounterEvent");
    expect(source).toContain("serializeEncounter(execution.document)");
  });

  it("creates one server-owned maneuver roll before the transaction", () => {
    expect(source).toContain("vehicleManeuverRoll");
    expect(source).toContain('event.type === "vehicle-maneuver"');
    expect(source).toContain("d20: vehicleManeuverRoll");
  });

  it("creates stable server-owned pursuit rolls before the transaction", () => {
    expect(source).toContain("vehiclePursuitRolls");
    expect(source).toContain('event.type === "resolve-vehicle-pursuit"');
    expect(source).toContain("d20Rolls: vehiclePursuitRolls");
  });

  it("persists the server-derived session after a round advancement", () => {
    expect(source).toContain("current.session");
    expect(source).toContain("advanced?.session ?? delayedSession");
    expect(source).toContain("session: resolvedTurnSession");
    expect(source).not.toContain("regeneration:");
  });

  it("persists administrator-controlled Regeneration source access through session state", () => {
    expect(source).toContain("applySessionEvent");
    expect(source).toContain("isEncounterSessionEvent(event)");
    expect(source).toContain("sourceSession");
    expect(source).toContain("session: sourceSession");
  });

  it("routes all session lifecycle events through the persisted session branch", () => {
    expect(source).toContain("isEncounterSessionEvent");
    expect(source).toContain(
      "const sessionEvent = isEncounterSessionEvent(event)",
    );
    expect(source).toContain("current.state");
    expect(source).toContain("session: sourceSession");
  });

  it("routes Construct repair through the persisted session branch", () => {
    expect(source).toContain("repair-construct");
    expect(source).toContain("applySessionEvent");
    expect(source).toContain("session: sourceSession");
  });

  it("persists Hero Point recovery and the condition change in one transaction", () => {
    expect(source).toContain("executeHeroPointRecovery");
    expect(source).toContain('event.type === "recover-hero-point"');
    expect(source).toContain("heroPointRecovery.session");
    expect(source).toContain("transaction.update(reference");
    expect(source).toContain("user.uid");
  });

  it("persists Seize Initiative election and Hero Point spending in one transaction", () => {
    expect(source).toContain("executeSeizeInitiative");
    expect(source).toContain('event.type === "seize-initiative"');
    expect(source).toContain("seizeInitiativeExecution.session");
    expect(source).toContain("seizeInitiativeExecution.encounter");
    expect(source).toContain("startEncounterStateWithInitiative");
    expect(source).toContain("initiativeRollSeed");
    expect(source).toContain("transaction.update(reference");
  });

  it("routes inanimate object damage and repair through the persisted session branch", () => {
    expect(source).toContain("adjudicate-object-damage");
    expect(source).toContain("repair-object");
    expect(source).toContain("applySessionEvent");
    expect(source).toContain("session: sourceSession");
  });
});

describe("alternate vehicle deployment transaction", () => {
  it("uses the frozen session to persist the vehicle and Hero Point update together", () => {
    expect(source).toContain("executeAlternateVehicleDeployment");
    expect(source).toContain('event.type === "deploy-alternate-vehicle"');
    expect(source).toContain("vehicleDeployment.session");
    expect(source).toContain("vehicleDeployment.encounter");
    expect(source).toContain("transaction.update(reference");
    expect(source).toContain("state: nextState");
    expect(source).toContain("session: sourceSession");
  });

  it("does not accept a client vehicle profile in the deployment command", () => {
    expect(source).toContain("parseEncounterEvent(await request.json())");
    expect(source).toContain("executeAlternateVehicleDeployment(");
    expect(source).toContain("current.session");
  });

  it("persists the reducer state to Firestore and returns the serialized encounter", () => {
    expect(source).toContain("transaction.update(reference");
    expect(source).toContain("state: nextState");
    expect(source).toContain("serializeEncounter(execution.document)");
  });
});

describe("remote vehicle state persistence", () => {
  it("preserves the vehicle position in the stored encounter document", () => {
    const document = mapStoredEncounter("encounter-remote-vehicle", {
      adminId: "admin-1",
      title: "Veículo remoto",
      participantUserIds: ["user-1"],
      state: {
        participants: {
          driver: {
            id: "driver",
            label: "Piloto",
            initiative: 10,
            vehicleControlMode: "remote",
            vehiclePosition: { x: 30, y: -15 },
          },
        },
      },
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    const serialized = serializeEncounter(document);
    expect(serialized.state.participants.driver).toMatchObject({
      vehicleControlMode: "remote",
      vehiclePosition: { x: 30, y: -15 },
    });
  });

  it("preserves the latest validated vehicle pursuit result through Firestore mapping", () => {
    const lastVehiclePursuit = {
      pursuerParticipantId: "pursuer",
      pursuedParticipantId: "quarry",
      outcome: "caught" as const,
      winner: "pursuer" as const,
      pursuer: {
        participantId: "pursuer",
        participantLabel: "Piloto perseguidor",
        vehicleLabel: "Viatura",
        d20: 15,
        modifierTotal: 14,
        total: 29,
        modifiers: [
          { label: "Destreza", value: 4 },
          { label: "Veículos", value: 8 },
          { label: "Outros", value: 2 },
        ],
      },
      pursued: {
        participantId: "quarry",
        participantLabel: "Piloto em fuga",
        vehicleLabel: "Carro de fuga",
        d20: 10,
        modifierTotal: 14,
        total: 24,
        modifiers: [
          { label: "Destreza", value: 4 },
          { label: "Veículos", value: 8 },
          { label: "Outros", value: 2 },
        ],
      },
    };
    const document = mapStoredEncounter("encounter-vehicle-pursuit", {
      adminId: "admin-1",
      title: "Perseguição",
      participantUserIds: [],
      state: { lastVehiclePursuit },
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    expect(serializeEncounter(document).state.lastVehiclePursuit).toEqual(
      lastVehiclePursuit,
    );
  });
});

describe("vehicle maneuver session resolution", () => {
  it("records an automatic failure for a vehicle maneuver when Dexterity is absent", async () => {
    const participantId = "owner-1";
    let state = applyEncounterEvent(createEncounterState("encounter-1"), {
      type: "add-participant",
      participant: {
        id: participantId,
        userId: "owner-1",
        characterId: "hero-1",
        label: "Piloto",
        initiative: 10,
        position: { x: 0, y: 0 },
        vehicleAssetId: "vehicle-1",
        vehicleLabel: "Viatura",
        vehicleProfile: {
          kind: "vehicle",
          size: "medium",
          strength: 0,
          speed: [{ mode: "ground", effectId: "speed", rank: 5 }],
          defense: 0,
          toughness: 5,
        },
        vehicleOperator: {
          skill: {
            id: "VEICULOS",
            name: "Veículos",
            attribute: "DES",
            value: 8,
            onlyTrained: true,
          },
          attribute: {
            id: "DES",
            name: "Destreza",
            abbreviation: "DES",
            color: "#000",
            value: 4,
            type: "attribute",
          },
        },
      },
    }).state;
    state = startEncounterStateWithInitiative(state, () => 10).state;
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId,
      kind: "character",
      absentAbilities: ["DES"],
    }).state;
    adminFirestore.setStoredDocument({
      adminId: "admin-1",
      title: "Manobra",
      participantUserIds: ["owner-1"],
      state,
      session,
      status: "active",
      version: 1,
      createdAt: new Date("2026-09-29T12:00:00.000Z"),
      updatedAt: new Date("2026-09-29T12:00:00.000Z"),
    });

    const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      const response = await POST(
        new Request("http://localhost/api/encounters/encounter-1/events", {
          method: "POST",
          headers: {
            Authorization: "Bearer owner-token",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            event: {
              type: "vehicle-maneuver",
              participantId,
              mode: "ground",
              maneuverId: "tight-turn",
              position: { x: 1, y: 0 },
            },
          }),
        }),
        { params: Promise.resolve({ encounterId: "encounter-1" }) },
      );
      const body = await response.json();
      const write = adminFirestore.transactionUpdate.mock.calls[0]?.[1];

      expect(response.status).toBe(200);
      expect(write).toMatchObject({
        state: {
          actionsByParticipant: { [participantId]: { move: 0 } },
          lastVehicleManeuver: {
            moved: false,
            outcome: "failure",
            automaticFailure: { requiredAbilityId: "DES" },
          },
        },
      });
      expect(write?.state).not.toHaveProperty(
        "lastVehicleManeuver.check.request.d20",
      );
      expect(body.encounter.state.lastVehicleManeuver).toMatchObject({
        moved: false,
        automaticFailure: { requiredAbilityId: "DES" },
      });
    } finally {
      random.mockRestore();
    }
  });
});

describe("GM skill adjudication route", () => {
  it("persists the administrator's session append for a GM skill adjudication", async () => {
    const participantId = createCharacterEncounterParticipantId(
      "owner-1",
      "hero-1",
    );
    let state = applyEncounterEvent(createEncounterState("encounter-1"), {
      type: "add-participant",
      participant: {
        id: participantId,
        userId: "owner-1",
        characterId: "hero-1",
        label: "Hero",
        initiative: 10,
      },
    }).state;
    state = startEncounterStateWithInitiative(state, () => 10).state;
    let session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId,
      kind: "character",
    }).state;
    const initial = {
      adminId: "admin-1",
      title: "Adjudicação",
      participantUserIds: ["owner-1"],
      state,
      session,
      status: "active",
      version: 1,
      createdAt: new Date("2026-09-29T12:00:00.000Z"),
      updatedAt: new Date("2026-09-29T12:00:00.000Z"),
    };
    adminFirestore.setStoredDocument(initial);
    adminFirestore.setIdentity({ uid: "admin-1", admin: true });

    const response = await POST(
      new Request("http://localhost/api/encounters/encounter-1/events", {
        method: "POST",
        headers: {
          Authorization: "Bearer admin-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          event: {
            type: "gm-adjudicate-skill-check",
            participantId,
            skillId: "ESPECIALIDADE",
            specialization: "Direito",
            taskContext: "Teste",
            gmApproved: true,
            resultSummary: "Sucesso marginal",
            gmDecision: "Você escapa",
          },
        }),
      }),
      { params: Promise.resolve({ encounterId: "encounter-1" }) },
    );
    const body = await response.json();
    const write = adminFirestore.transactionUpdate.mock.calls[0]?.[1];

    expect(response.status).toBe(200);
    expect(adminFirestore.runTransaction).toHaveBeenCalledOnce();
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledOnce();
    expect(write.state).toEqual(initial.state);
    expect(write.session).toEqual({
      ...initial.session,
      gmSkillAdjudications: [
        {
          type: "gm-adjudicate-skill-check",
          participantId,
          skillId: "ESPECIALIDADE",
          specialization: "Direito",
          taskContext: "Teste",
          gmApproved: true,
          resultSummary: "Sucesso marginal",
          gmDecision: "Você escapa",
        },
      ],
    });
    expect(body.encounter.session.gmSkillAdjudications).toHaveLength(1);
    expect(body.encounter.state).toEqual(initial.state);
    expect(body.encounter.participantUserIds).toEqual(
      initial.participantUserIds,
    );
  });

  it("rejects a GM skill adjudication for a participant not in the encounter", async () => {
    const participantId = "nonexistent";
    let state = applyEncounterEvent(createEncounterState("encounter-1"), {
      type: "add-participant",
      participant: {
        id: "hero-1",
        userId: "owner-1",
        characterId: "hero-1",
        label: "Hero",
        initiative: 10,
      },
    }).state;
    state = startEncounterStateWithInitiative(state, () => 10).state;
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
    }).state;
    adminFirestore.setStoredDocument({
      adminId: "admin-1",
      title: "Adjudicação",
      participantUserIds: ["owner-1"],
      state,
      session,
      status: "active",
      version: 1,
      createdAt: new Date("2026-09-29T12:00:00.000Z"),
      updatedAt: new Date("2026-09-29T12:00:00.000Z"),
    });
    adminFirestore.setIdentity({ uid: "admin-1", admin: true });

    const response = await POST(
      new Request("http://localhost/api/encounters/encounter-1/events", {
        method: "POST",
        headers: {
          Authorization: "Bearer admin-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          event: {
            type: "gm-adjudicate-skill-check",
            participantId,
            skillId: "ESPECIALIDADE",
            taskContext: "Teste",
            resultSummary: "summary",
            gmDecision: "decision",
          },
        }),
      }),
      { params: Promise.resolve({ encounterId: "encounter-1" }) },
    );

    expect(response.status).toBe(403);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
  });

  it("rejects a GM skill adjudication for a participant removed from the encounter but still in session", async () => {
    const removedParticipantId = createCharacterEncounterParticipantId(
      "owner-1",
      "hero-1",
    );
    const otherParticipantId = createCharacterEncounterParticipantId(
      "owner-2",
      "hero-2",
    );
    let state = applyEncounterEvent(createEncounterState("encounter-1"), {
      type: "add-participant",
      participant: {
        id: removedParticipantId,
        userId: "owner-1",
        characterId: "hero-1",
        label: "Hero",
        initiative: 10,
      },
    }).state;
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id: otherParticipantId,
        userId: "owner-2",
        characterId: "hero-2",
        label: "Other",
        initiative: 5,
      },
    }).state;
    // Remove the participant from the encounter (but not from session)
    state = applyEncounterEvent(state, {
      type: "remove-participant",
      participantId: removedParticipantId,
    }).state;
    state = startEncounterStateWithInitiative(state, () => 10).state;
    // Session still has the participant registered
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: removedParticipantId,
      kind: "character",
    }).state;
    adminFirestore.setStoredDocument({
      adminId: "admin-1",
      title: "Adjudicação",
      participantUserIds: ["owner-1"],
      state,
      session,
      status: "active",
      version: 1,
      createdAt: new Date("2026-09-29T12:00:00.000Z"),
      updatedAt: new Date("2026-09-29T12:00:00.000Z"),
    });
    adminFirestore.setIdentity({ uid: "admin-1", admin: true });

    const response = await POST(
      new Request("http://localhost/api/encounters/encounter-1/events", {
        method: "POST",
        headers: {
          Authorization: "Bearer admin-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          event: {
            type: "gm-adjudicate-skill-check",
            participantId: removedParticipantId,
            skillId: "ESPECIALIDADE",
            taskContext: "Teste",
            resultSummary: "summary",
            gmDecision: "decision",
          },
        }),
      }),
      { params: Promise.resolve({ encounterId: "encounter-1" }) },
    );

    expect(response.status).toBe(403);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
  });

  it("rejects a non-administrator GM skill adjudication without mutating the encounter", async () => {
    const participantId = createCharacterEncounterParticipantId(
      "owner-1",
      "hero-1",
    );
    let state = applyEncounterEvent(createEncounterState("encounter-1"), {
      type: "add-participant",
      participant: {
        id: participantId,
        userId: "owner-1",
        characterId: "hero-1",
        label: "Hero",
        initiative: 10,
      },
    }).state;
    state = startEncounterStateWithInitiative(state, () => 10).state;
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId,
      kind: "character",
    }).state;
    adminFirestore.setStoredDocument({
      adminId: "admin-1",
      title: "Adjudicação",
      participantUserIds: ["owner-1"],
      state,
      session,
      status: "active",
      version: 1,
      createdAt: new Date("2026-09-29T12:00:00.000Z"),
      updatedAt: new Date("2026-09-29T12:00:00.000Z"),
    });

    const response = await POST(
      new Request("http://localhost/api/encounters/encounter-1/events", {
        method: "POST",
        headers: {
          Authorization: "Bearer owner-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          event: {
            type: "gm-adjudicate-skill-check",
            participantId,
            skillId: "ESPECIALIDADE",
            specialization: "Direito",
            taskContext: "Teste",
            gmApproved: true,
            resultSummary: "summary",
            gmDecision: "decision",
          },
        }),
      }),
      { params: Promise.resolve({ encounterId: "encounter-1" }) },
    );

    expect(response.status).toBe(403);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
  });

  it("rejects GM skill adjudication with prototype-pollution participantId", async () => {
    const participantId = createCharacterEncounterParticipantId(
      "owner-1",
      "hero-1",
    );
    let state = applyEncounterEvent(createEncounterState("encounter-1"), {
      type: "add-participant",
      participant: {
        id: participantId,
        userId: "owner-1",
        characterId: "hero-1",
        label: "Hero",
        initiative: 10,
      },
    }).state;
    state = startEncounterStateWithInitiative(state, () => 10).state;
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId,
      kind: "character",
    }).state;
    adminFirestore.setStoredDocument({
      adminId: "admin-1",
      title: "Adjudicação",
      participantUserIds: ["owner-1"],
      state,
      session,
      status: "active",
      version: 1,
      createdAt: new Date("2026-09-29T12:00:00.000Z"),
      updatedAt: new Date("2026-09-29T12:00:00.000Z"),
    });
    adminFirestore.setIdentity({ uid: "admin-1", admin: true });

    const response = await POST(
      new Request("http://localhost/api/encounters/encounter-1/events", {
        method: "POST",
        headers: {
          Authorization: "Bearer admin-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          event: {
            type: "gm-adjudicate-skill-check",
            participantId: "constructor",
            skillId: "ESPECIALIDADE",
            taskContext: "Teste",
            resultSummary: "summary",
            gmDecision: "decision",
          },
        }),
      }),
      { params: Promise.resolve({ encounterId: "encounter-1" }) },
    );

    expect(response.status).toBe(403);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
  });
});

describe("affliction resistance by Extra Effort", () => {
  const send = (event: object, token = true) =>
    POST(
      new Request("http://localhost/api/encounters/encounter-1/events", {
        method: "POST",
        headers: token ? { Authorization: "Bearer token" } : {},
        body: JSON.stringify({ event }),
      }),
      { params: Promise.resolve({ encounterId: "encounter-1" }) },
    );

  it("uses one die across Firestore retries and rejects stale replay without writing again", async () => {
    adminFirestore.setStoredDocument({ ...resistanceFixture() });
    adminFirestore.setSheet({ ...resistanceCharacter(2) });
    const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      type Callback = Parameters<typeof adminFirestore.runTransaction>[0];
      adminFirestore.runTransaction.mockImplementationOnce(
        async (callback: Callback) => {
          await callback({
            get: adminFirestore.transactionGet,
            update: vi.fn(),
          });
          return callback({
            get: adminFirestore.transactionGet,
            update: adminFirestore.transactionUpdate,
          });
        },
      );
      const response = await send(resistanceCommand);
      expect(response.status).toBe(200);
      expect(random).toHaveBeenCalledTimes(1);
      const patch = adminFirestore.transactionUpdate.mock.calls[0]?.[1];
      expect(patch).toMatchObject({
        version: 4,
        state: { afflictionRecoverySchedule: { pending: [] } },
        session: {
          participants: {
            target: {
              extraEffort: { usedTurnKey: "1:target", pendingFatigue: 1 },
            },
          },
        },
      });
      adminFirestore.setStoredDocument({ ...resistanceFixture(), ...patch });
      expect((await send(resistanceCommand)).status).toBe(409);
      expect(random).toHaveBeenCalledTimes(1);
      expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(1);
    } finally {
      random.mockRestore();
    }
  });

  it("shares the once-per-turn ledger with the existing Extra Action in either order", async () => {
    const fixture = resistanceFixture(false, false);
    const action = { type: "use-extra-effort-action", participantId: "target", round: fixture.state.round };
    const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      for (const [first, second] of [
        [action, { ...resistanceCommand, expectedVersion: 4 }],
        [resistanceCommand, action],
      ] as const) {
        adminFirestore.transactionUpdate.mockClear();
        random.mockClear();
        adminFirestore.setStoredDocument({ ...fixture });
        adminFirestore.setSheet({ ...resistanceCharacter(2) });
        expect((await send(first)).status).toBe(200);
        const patch = adminFirestore.transactionUpdate.mock.calls[0]?.[1];
        expect(patch).toMatchObject({
          version: 4, session: { participants: { target: { extraEffort: {
            usedTurnKey: "1:target", pendingFatigue: 1,
          } } } },
        });
        adminFirestore.setStoredDocument({ ...fixture, ...patch });
        expect((await send(second)).status).toBe(409);
        expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(1);
        expect(random).toHaveBeenCalledTimes(first.type === "use-extra-effort-action" ? 0 : 1);
      }
    } finally { random.mockRestore(); }
  });

  it("rejects forged roll/type, unauthorized caller and unavailable target before a roll/write", async () => {
    adminFirestore.setStoredDocument({ ...resistanceFixture() });
    adminFirestore.setSheet({ ...resistanceCharacter(2) });
    const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      expect((await send(resistanceCommand, false)).status).toBe(401);
      expect((await send({ ...resistanceCommand, difficulty: 1 })).status).toBe(
        400,
      );
      expect(
        (await send({ ...resistanceCommand, expectedVersion: 3.1 })).status,
      ).toBe(400);
      adminFirestore.setIdentity({ uid: "admin", admin: true });
      expect((await send(resistanceCommand)).status).toBe(403);
      adminFirestore.setIdentity({ uid: "owner-1", admin: false });
      expect(
        (await send({ ...resistanceCommand, scheduleId: "forged" })).status,
      ).toBe(409);
      adminFirestore.setSheet();
      expect((await send(resistanceCommand)).status).toBe(409);
      adminFirestore.setSheet({ ...resistanceCharacter(), userId: "unlinked" });
      expect((await send(resistanceCommand)).status).toBe(409);
      expect(random).not.toHaveBeenCalled();
      expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
    } finally {
      random.mockRestore();
    }
  });
});

describe("GM-authenticated grounded Leaping", () => {
  it("uses owned Firestore power, rejects bad/stale/unauthorized commands, and persists the destination once", async () => {
    const participantId = "hero";
    let state = applyEncounterEvent(createEncounterState("encounter-1"), {
      type: "add-participant",
      participant: {
        id: participantId,
        userId: "owner-1",
        characterId: "hero-sheet",
        label: "Hero",
        initiative: 10,
        position: { x: 0, y: 0 },
      },
    }).state;
    state = applyEncounterEvent(state, { type: "start-encounter" }).state;
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId,
      kind: "character",
    }).state;
    adminFirestore.setStoredDocument({
      adminId: "admin-1",
      title: "Leaping",
      status: "active",
      participantUserIds: ["admin-1", "owner-1"],
      version: 3,
      createdAt: new Date(),
      updatedAt: new Date(),
      state,
      session,
    });
    const powers = [
      {
        id: "leap",
        name: "Salto",
        rank: 1,
        modifiers: [],
        descriptors: [],
        effects: [EFFECTS.find(({ id }) => id === "salto")!],
      },
    ];
    const event = {
      type: "leap",
      participantId,
      position: { x: 9, y: 12 },
      expectedVersion: 3,
      gmConfirmedGroundedPath: true,
    };
    const submit = (changes: Record<string, unknown> = {}) =>
      POST(
        new Request("http://localhost/api/encounters/encounter-1/events", {
          method: "POST",
          headers: { Authorization: "Bearer test" },
          body: JSON.stringify({ event: { ...event, ...changes } }),
        }),
        { params: Promise.resolve({ encounterId: "encounter-1" }) },
      );
    expect((await submit()).status).toBe(403);
    adminFirestore.setIdentity({ uid: "another-admin", admin: true });
    expect((await submit()).status).toBe(403);
    adminFirestore.setIdentity({ uid: "admin-1", admin: true });
    expect((await submit({ rank: 20 })).status).toBe(400);
    expect((await submit({ expectedVersion: 2 })).status).toBe(409);
    expect(adminFirestore.collection).not.toHaveBeenCalledWith("users");
    // The same character ID in a different user's collection is not a fallback.
    adminFirestore.setCharacterDocument("not-owner", "hero-sheet", {
      userId: "not-owner",
      powers,
    });
    expect((await submit()).status).toBe(409);
    adminFirestore.setCharacterDocument("owner-1", "hero-sheet", {
      userId: "not-owner",
      powers,
    });
    expect((await submit()).status).toBe(409);
    adminFirestore.setCharacterDocument("owner-1", "hero-sheet", {
      userId: "owner-1",
      powers,
    });
    expect((await submit({ position: { x: 10, y: 12 } })).status).toBe(409);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();

    const response = await submit();
    expect(adminFirestore.transactionGet).toHaveBeenCalledWith({
      id: "hero-sheet",
      path: "users/owner-1/characters/hero-sheet",
    });
    expect(adminFirestore.collection).not.toHaveBeenCalledWith("characters");
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.encounter.version).toBe(4);
    expect(result.encounter.state.participants.hero.position).toEqual(
      event.position,
    );
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(1);
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ id: "encounter-1" }),
      expect.objectContaining({
        version: 4,
        state: expect.objectContaining({
          actionsByParticipant: state.actionsByParticipant,
        }),
      }),
    );
  });
});

describe("GM-authenticated basic Teleport", () => {
  it("uses owned Firestore power, rejects bad/stale/unauthorized commands, and persists the destination once", async () => {
    const participantId = "hero";
    let state = applyEncounterEvent(createEncounterState("encounter-1"), {
      type: "add-participant",
      participant: {
        id: participantId,
        userId: "owner-1",
        characterId: "hero-sheet",
        label: "Hero",
        initiative: 10,
        position: { x: 0, y: 0 },
      },
    }).state;
    state = applyEncounterEvent(state, { type: "start-encounter" }).state;
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId,
      kind: "character",
    }).state;
    adminFirestore.setStoredDocument({
      adminId: "admin-1",
      title: "Teleporting",
      status: "active",
      participantUserIds: ["admin-1", "owner-1"],
      version: 3,
      createdAt: new Date(),
      updatedAt: new Date(),
      state,
      session,
    });
    const powers = [
      {
        id: "teleport",
        name: "Teleporte",
        rank: 1,
        modifiers: [],
        descriptors: [],
        effects: [EFFECTS.find(({ id }) => id === "teleporte")!],
      },
    ];
    const event = {
      type: "teleport",
      participantId,
      position: { x: 36, y: 48 },
      expectedVersion: 3,
      gmConfirmedTeleportDestination: true,
    };
    const submit = (changes: Record<string, unknown> = {}) =>
      POST(
        new Request("http://localhost/api/encounters/encounter-1/events", {
          method: "POST",
          headers: { Authorization: "Bearer test" },
          body: JSON.stringify({ event: { ...event, ...changes } }),
        }),
        { params: Promise.resolve({ encounterId: "encounter-1" }) },
      );
    expect((await submit()).status).toBe(403);
    adminFirestore.setIdentity({ uid: "another-admin", admin: true });
    expect((await submit()).status).toBe(403);
    adminFirestore.setIdentity({ uid: "admin-1", admin: true });
    expect((await submit({ rank: 20 })).status).toBe(400);
    // Sharing a map dialog must not make the two confirmation contracts interchangeable.
    expect(
      (
        await submit({
          gmConfirmedTeleportDestination: undefined,
          gmConfirmedGroundedPath: true,
        })
      ).status,
    ).toBe(400);
    expect((await submit({ type: "leap" })).status).toBe(400);
    expect((await submit({ expectedVersion: 2 })).status).toBe(409);
    expect(adminFirestore.collection).not.toHaveBeenCalledWith("users");
    // The same character ID in a different user's collection is not a fallback.
    adminFirestore.setCharacterDocument("not-owner", "hero-sheet", {
      userId: "not-owner",
      powers,
    });
    expect((await submit()).status).toBe(409);
    adminFirestore.setCharacterDocument("owner-1", "hero-sheet", {
      userId: "not-owner",
      powers,
    });
    expect((await submit()).status).toBe(409);
    adminFirestore.setCharacterDocument("owner-1", "hero-sheet", {
      userId: "owner-1",
      powers,
    });
    expect((await submit({ position: { x: 37, y: 48 } })).status).toBe(409);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();

    const response = await submit();
    expect(adminFirestore.transactionGet).toHaveBeenCalledWith({
      id: "hero-sheet",
      path: "users/owner-1/characters/hero-sheet",
    });
    expect(adminFirestore.collection).not.toHaveBeenCalledWith("characters");
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.encounter.version).toBe(4);
    expect(result.encounter.state.participants.hero.position).toEqual(
      event.position,
    );
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(1);
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ id: "encounter-1" }),
      expect.objectContaining({
        version: 4,
        state: expect.objectContaining({
          actionsByParticipant: {
            ...state.actionsByParticipant,
            [participantId]: {
              ...state.actionsByParticipant[participantId],
              standard: 1,
              move: 0,
            },
          },
        }),
      }),
    );
    adminFirestore.setStoredDocument({
      ...result.encounter,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    expect((await submit()).status).toBe(409);
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(1);
  });
});

describe("Cloud review authority at the turn boundary", () => {
  it("rejects a player's or stale GM's confirmation without writing a new turn", async () => {
    const participantId = createCharacterEncounterParticipantId("owner-1", "hero-1");
    const seeded = applyEncounterEvent(createEncounterState("encounter-1"), {
      type: "add-participant",
      participant: { id: participantId, userId: "owner-1", characterId: "hero-1", initiative: 15, label: "Herói" },
    }).state;
    const state = applyEncounterEvent(seeded, { type: "start-encounter" }).state;
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant", participantId, kind: "character",
    }).state;
    adminFirestore.setStoredDocument({
      state, session, adminId: "gm", title: "Encontro", participantUserIds: ["owner-1"], status: "active", version: 4,
      createdAt: new Date("2026-11-27T21:00:00Z"), updatedAt: new Date("2026-11-27T21:00:00Z"),
    });
    const send = (expectedVersion: number) => POST(
      new Request("https://example.test/events", {
        method: "POST", headers: { Authorization: "Bearer fixture", "Content-Type": "application/json" },
        body: JSON.stringify({ event: { type: "advance-turn", cloudReview: { expectedVersion, rows: [] } } }),
      }),
      { params: Promise.resolve({ encounterId: "encounter-1" }) },
    );
    expect((await send(4)).status).toBe(403);
    adminFirestore.setIdentity({ uid: "gm", admin: true });
    expect((await send(3)).status).toBe(409);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
    expect((await send(4)).status).toBe(200);
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(1);
  });
});

describe("Concrete social interaction event", () => {
  it("only permits GM-confirmed contexts, taking ranks from both real sheets", async () => {
    adminFirestore.reset();
    const f = disarmFixture();
    adminFirestore.setStoredDocument({
      state: f.encounter, session: f.session, adminId: "gm", version: 3, status: "active",
      participantUserIds: ["actor", "holder"], title: "Cena", createdAt: new Date(0), updatedAt: new Date(0),
    });
    adminFirestore.setCharacterDocument("actor", "char-actor", { ...f.actor, advantages: [
      { id: "atrativo", advantageId: "atrativo", ranks: 2 },
    ] });
    adminFirestore.setCharacterDocument("holder", "char-holder", { ...f.holder });
    const event = { type: "social-interaction", participantId: "actor", targetId: "holder", purpose: "seduce",
      targetNature: "other", communication: "understands", appearanceMatters: true, difficulty: 15, expectedVersion: 3 };
    const send = (body: unknown) => POST(new Request("http://localhost/api/encounters/encounter-1/events", {
      method: "POST", headers: {Authorization: "Bearer test"}, body: JSON.stringify({event: body}),
    }), {params: Promise.resolve({encounterId: "encounter-1"})});
    const dice = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      adminFirestore.setIdentity({ uid: "actor", admin: false });
      expect((await send(event)).status).toBe(403);
      adminFirestore.setIdentity({ uid: "gm", admin: true });
      expect((await send({ ...event, attractiveBonus: 20 })).status).toBe(400);
      expect((await send({ ...event, expectedVersion: 2 })).status).toBe(409);
      expect((await send({ ...event, targetId: "fabricated" })).status).toBe(409);
      expect(dice).not.toHaveBeenCalled();
      expect((await send(event)).status).toBe(200);
      expect(dice).toHaveBeenCalledTimes(1);
      const writes = adminFirestore.transactionUpdate.mock.calls;
      expect(writes[writes.length - 1]?.[1]).toMatchObject({
        version: 4, session: f.session,
        state: { lastSocialInteraction: { outcome: "success", total: 16, attractiveBonus: 5 } },
      });
    } finally { dice.mockRestore(); }
  });
});

describe("Benefit event", () => {
  it("writes a GM decision only against a real allocation, without taking any die roll", async () => {
    adminFirestore.reset();
    const f = disarmFixture();
    adminFirestore.setStoredDocument({
      state: f.encounter, session: f.session, adminId: "gm", version: 3, status: "active",
      participantUserIds: ["actor", "holder"], title: "Cena", createdAt: new Date(0), updatedAt: new Date(0),
    });
    adminFirestore.setCharacterDocument("actor", "char-actor", { ...f.actor, advantages: [
      { id: "benefit", advantageId: "beneficio", ranks: 1, benefitSelections: [{ kind: "wealth", ranks: 1 }] },
    ] });
    const event = { type: "adjudicate-benefit", participantId: "actor", benefitKind: "wealth",
      decision: "accepted", publicSummary: "Acesso aprovado pela mesa.", expectedVersion: 3 };
    const send = (body: unknown) => POST(new Request("http://localhost/api/encounters/encounter-1/events", {
      method: "POST", headers: {Authorization: "Bearer test"}, body: JSON.stringify({event: body}),
    }), {params: Promise.resolve({encounterId: "encounter-1"})});
    const dice = vi.spyOn(Math, "random");
    try {
      adminFirestore.setIdentity({ uid: "actor", admin: false });
      expect((await send(event)).status).toBe(403);
      adminFirestore.setIdentity({ uid: "gm", admin: true });
      expect((await send({ ...event, ranks: 9 })).status).toBe(400);
      expect((await send({ ...event, benefitKind: "ambidexterity" })).status).toBe(409);
      expect((await send(event)).status).toBe(200);
      expect(dice).not.toHaveBeenCalled();
      const writes = adminFirestore.transactionUpdate.mock.calls;
      expect(writes[writes.length - 1]?.[1]).toMatchObject({
        version: 4, session: f.session,
        state: { benefitAdjudications: [{ benefitKind: "wealth", ranks: 1, adjudicatorId: "gm" }] },
      });
    } finally { dice.mockRestore(); }
  });
});

describe("Meditative Trance event", () => {
  it("does not admit invented observations or rolls supplied by request, and persists typed condition", async () => {
    adminFirestore.reset();
    const f = disarmFixture();
    adminFirestore.setStoredDocument({
      state: f.encounter, session: f.session, adminId: "gm", version: 3, status: "active",
      participantUserIds: ["actor", "holder"], title: "Cena", createdAt: new Date(0), updatedAt: new Date(0),
    });
    adminFirestore.setCharacterDocument("actor", "char-actor", {
      ...f.actor, advantages: [{ id: "trance", advantageId: "transe", ranks: 1 }],
    });
    const event = { type: "meditative-trance", operation: "enter", participantId: "actor",
      uninterruptedSeconds: 60, expectedVersion: 3 };
    const send = (body: unknown) => POST(new Request("http://localhost/api/encounters/encounter-1/events", {
      method: "POST", headers: {Authorization: "Bearer test"}, body: JSON.stringify({event: body}),
    }), {params: Promise.resolve({encounterId: "encounter-1"})});
    const dice = vi.spyOn(Math, "random").mockReturnValue(0.85);
    try {
      adminFirestore.setIdentity({ uid: "actor", admin: false });
      expect((await send(event)).status).toBe(403);
      adminFirestore.setIdentity({ uid: "gm", admin: true });
      expect((await send({ ...event, uninterruptedSeconds: 59 })).status).toBe(400);
      expect((await send({ ...event, total: 20 })).status).toBe(400);
      expect((await send({ ...event, expectedVersion: 2 })).status).toBe(409);
      expect(dice).not.toHaveBeenCalled();
      expect((await send(event)).status).toBe(200);
      expect(dice).toHaveBeenCalledTimes(1);
      const writes = adminFirestore.transactionUpdate.mock.calls;
      expect(writes[writes.length - 1]?.[1]).toMatchObject({
        version: 4,
        state: { lastMeditativeTrance: { outcome: "entered", participantId: "actor", total: 18 } },
        session: { participants: { actor: { conditions: [{
          conditionId: "transe-meditativo", tranceAwarenessDc: 18,
        }] } } },
      });
    } finally { dice.mockRestore(); }
  });
});

describe("Atordoar event", () => {
  it("validates GM, actual purchased skill and request concurrency", async () => {
    adminFirestore.reset();
    const f = disarmFixture();
    adminFirestore.setStoredDocument({
      state: f.encounter, adminId: "gm", version: 3, session: f.session, status: "active",
      participantUserIds: ["actor", "holder"], title: "On the roof", createdAt: new Date(0), updatedAt: new Date(0),
    });
    adminFirestore.setCharacterDocument("actor", "char-actor", {
      ...f.actor,
      advantages: [{id: "daze-1", advantageId: "atordoar", ranks: 1, dazeSkillIds: ["ENGANACAO"]}],
    });
    adminFirestore.setCharacterDocument("holder", "char-holder", { ...f.holder });
    const event = { type: "daze", participantId: "actor", targetId: "holder", skillId: "ENGANACAO",
      interaction: "understands", expectedVersion: 3 };
    const send = (body: unknown) => POST(new Request("http://localhost/api/encounters/encounter-1/events", {
      method: "POST", headers: { Authorization: "Bearer test" }, body: JSON.stringify({ event: body }),
    }), { params: Promise.resolve({ encounterId: "encounter-1" }) });
    const random = vi.spyOn(Math, "random").mockReturnValueOnce(0.9).mockReturnValueOnce(0.2);
    try {
      adminFirestore.setIdentity({ uid: "actor", admin: false });
      expect((await send(event)).status).toBe(403);
      adminFirestore.setIdentity({ uid: "gm", admin: true });
      expect((await send({ ...event, total: 101 })).status).toBe(400);
      expect((await send({ ...event, expectedVersion: 2 })).status).toBe(409);
      expect((await send({ ...event, skillId: "INTIMIDACAO" })).status).toBe(409);
      expect(random).not.toHaveBeenCalled();
      expect((await send(event)).status).toBe(200);
      expect(random).toHaveBeenCalledTimes(2);
      const writes = adminFirestore.transactionUpdate.mock.calls;
      expect(writes[writes.length - 1]?.[1]).toMatchObject({
        version: 4,
        state: { lastDaze: { actorId: "actor", targetId: "holder", outcome: "dazed" }},
        session: { participants: { holder: { conditions: [{ conditionId: "tonto",
          duration: { kind: "turns", anchorParticipantId: "actor", remaining: 2 } }] }}},
      });
    } finally { random.mockRestore(); }
  });
});

describe("Revive treatment event", () => {
  it("requires the encounter GM and current version; writes state and conditions together", async () => {
    adminFirestore.reset();
    const f = disarmFixture();
    const session = applySessionEvent(f.session, { type: "apply-condition", condition: {
      id:"stun-1", conditionId:"atordoado", label:"Atordoado", participantId:"holder", components:["stunned"],
    }}).state;
    const document = {
      state:f.encounter, adminId:"gm", version:3, session, status:"active",
      participantUserIds:["actor","holder"], title:"Test Map", createdAt:new Date(0), updatedAt:new Date(0),
    };
    adminFirestore.setStoredDocument(document);
    adminFirestore.setCharacterDocument("actor","char-actor", {
      ...f.actor,
      skills:[{...INITIAL_SKILLS.find(({id})=>id==="TRATAMENTO"),value:3}],
    });
    const event={type:"treatment-revive",participantId:"actor",targetId:"holder",conditionInstanceId:"stun-1",withoutSupplies:false,expectedVersion:3};
    const send=(body: unknown) => POST(new Request("http://localhost/api/encounters/encounter-1/events", {
      method:"POST",headers:{Authorization:"Bearer test"},body:JSON.stringify({event:body}),
    }), {params:Promise.resolve({encounterId:"encounter-1"})});
    const random=vi.spyOn(Math,"random").mockReturnValue(0.9);
    try {
      adminFirestore.setIdentity({uid:"actor",admin:false});
      expect((await send(event)).status).toBe(403);
      adminFirestore.setIdentity({uid:"gm",admin:true});
      expect((await send({...event,total:50})).status).toBe(400);
      expect((await send({...event,expectedVersion:2})).status).toBe(409);
      expect((await send({...event,tools:"adequate"})).status).toBe(400);
      const { withoutSupplies: legacyRequired, ...base } = event;
      expect(legacyRequired).toBe(false);
      expect((await send({...base,tools:"any"})).status).toBe(400);
      expect((await send(base)).status).toBe(400);
      expect(random).not.toHaveBeenCalled();
      const response=await send({...base,tools:"adequate"});
      expect(response.status).toBe(200);
      expect(adminFirestore.transactionUpdate).toHaveBeenCalledWith(expect.anything(),expect.objectContaining({
        version:4, state:expect.objectContaining({lastTreatmentRevive:expect.objectContaining({outcome:"revived",total:22})}),
        session:expect.objectContaining({participants:expect.objectContaining({holder:expect.objectContaining({conditions:[]})})}),
      }));
      expect(random).toHaveBeenCalledTimes(1);
    } finally { random.mockRestore(); }
  });
});

describe("authenticated opening surprise", () => {
  it("requires the encounter GM, applies start and conditions once, and clears them at the next round", async () => {
    const initial = createEncounterDocument({
      title: "Unexpected arrival",
      prepareInitiative: true,
      participants: [
        { userId: "owner-1", label: "First initiative", initiative: 16 },
        { userId: "owner-2", label: "Aware", initiative: 10 },
      ],
    }, "encounter-1", "admin-1");
    adminFirestore.setStoredDocument({ ...initial });
    const [first, second] = initial.state.initiativeOrder;
    const start = { type: "start-encounter", awareness: [
      { participantId: first, status: "surprised" },
      { participantId: second, status: "ready", sense: "vision" },
    ] };
    const post = (event: object) => POST(new Request("http://localhost/api/encounters/encounter-1/events", {
      method: "POST",
      headers: { Authorization: "Bearer id-token", "Content-Type": "application/json" },
      body: JSON.stringify({ event }),
    }), { params: Promise.resolve({ encounterId: "encounter-1" }) });
    adminFirestore.setIdentity({ uid: "owner-1", admin: true });
    expect((await post(start)).status).toBe(403);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
    adminFirestore.setIdentity({ uid: "admin-1", admin: true });
    const res = await post(start);
    expect(res.status).toBe(200);
    const started = (await res.json()).encounter;
    expect(started.state.activeParticipantId).toBe(second);
    expect(started.session.participants[first].conditions[0].conditionId).toBe("surprised");
    adminFirestore.setStoredDocument(started);
    expect((await post(start)).status).toBe(200);
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(1);
    const convert = { type: "convert-action", participantId: second, from: "standard", to: "move", expectedVersion: started.version };
    adminFirestore.setIdentity({ uid: "owner-1", admin: true });
    expect((await post(convert)).status).toBe(403);
    adminFirestore.setIdentity({ uid: "owner-2", admin: false });
    expect((await post({ ...convert, expectedVersion: started.version - 1 })).status).toBe(409);
    for (const id of ["dazed", "immobile"]) {
      const blocked = { ...started, session: applySessionEvent(started.session, {
        type: "apply-condition",
        condition: { id: `before-turn-${id}`, participantId: second, conditionId: id, label: id, components: [id] },
      }).state };
      adminFirestore.setStoredDocument(blocked);
      const writes = adminFirestore.transactionUpdate.mock.calls.length;
      expect((await post(convert)).status).toBe(400);
      expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(writes);
      const stillStandard = await post({ type: "spend-action", participantId: second, actionType: "standard" });
      expect(stillStandard.status).toBe(200);
      const after = (await stillStandard.json()).encounter;
      expect(after.version).toBe(started.version + 1);
      expect(after.state.actionsByParticipant[second]).toEqual({ standard: 0, move: 0, free: 1 });
    }
    adminFirestore.setStoredDocument(started);
    const change = await post(convert);
    expect(change.status).toBe(200);
    const converted = (await change.json()).encounter;
    expect(converted.state.actionsByParticipant[second]).toEqual({ standard: 0, move: 1, free: 1 });
    adminFirestore.setStoredDocument(converted);
    expect((await post(convert)).status).toBe(409);
    const spentResponse = await post({ type: "spend-action", participantId: second, actionType: "move" });
    expect(spentResponse.status).toBe(200);
    const spent = (await spentResponse.json()).encounter;
    expect(spent.state.actionsByParticipant[second]).toEqual({ standard: 0, move: 0, free: 1 });
    adminFirestore.setStoredDocument(spent);
    expect((await post({ type: "spend-action", participantId: second, actionType: "standard" })).status).toBe(400);
    adminFirestore.setIdentity({ uid: "admin-1", admin: true });
    const response = await post({ type: "advance-turn" });
    expect(response.status).toBe(200);
    const next = (await response.json()).encounter;
    expect(next.state.activeParticipantId).toBe(first);
    expect(next.state.surpriseRound).toBeUndefined();
    expect(next.session.participants[first].conditions).toEqual([]);
  });
});

it("reconciles over-cap surviving traits on hosted turn expiry and authorized reload", async () => {
  const { encounter, session, actor } = disarmFixture();
  const roundTwo = { ...encounter, round: 2 };
  const stale = setEnhancedTraitSources(session, "actor", [
    { powerId: "loss", kind: "mixed", pointsPerRank: 0, maintainedRound: 1, additions: [
      { kind: "ability", traitId: "PRE", rank: 1 }, { kind: "ability", traitId: "VIG", rank: -2 },
    ] },
    { powerId: "parry", kind: "defense", pointsPerRank: 1, maintainedRound: 2, additions: [{ traitId: "APARAR", rank: 2 }] },
    { powerId: "insight", kind: "ability", pointsPerRank: 2, maintainedRound: 2, additions: [{ traitId: "INT", rank: 1 }] },
  ]);
  adminFirestore.setStoredDocument({ id: "encounter-1", adminId: "gm", title: "Trait expiry",
    tabletop: true, participantUserIds: ["actor", "holder"], status: "active", version: 3,
    state: roundTwo, session: stale, createdAt: new Date(), updatedAt: new Date() });
  adminFirestore.setCharacterDocument("actor", actor.id, {
    ...actor, status: { ...actor.status, powerLevel: 5 },
    attributes: actor.attributes.map((a) => ({ ...a, value: a.id === "VIG" ? 6 : a.id === "LUT" ? 3 : 0 })),
    defenses: { aparar: 1 }, powers: [], skills: [], advantages: [], assets: [],
  });
  const context = { params: Promise.resolve({ encounterId: "encounter-1" }) };
  const headers = { Authorization: "Bearer fixture", "Content-Type": "application/json" };
  const read = () => GET(new Request("http://test.invalid/events", { headers }), context);
  adminFirestore.setIdentity({ uid: "outsider", admin: false });
  expect((await read()).status).toBe(404);
  expect(adminFirestore.transactionGet.mock.calls.some(([ref]) => ref.path?.includes("/characters/"))).toBe(false);

  adminFirestore.setIdentity({ uid: "gm", admin: true });
  const firstRead = await read();
  expect(firstRead.status).toBe(200);
  const reloaded = (await firstRead.json()).encounter.session;
  expect(getEnhancedTraitRank(reloaded, "actor", "defense", "APARAR")).toBe(0);
  expect(getEnhancedTraitRank(reloaded, "actor", "ability", "INT")).toBe(1);
  expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();

  const advanced = await POST(new Request("http://test.invalid/events", {
    method: "POST", headers, body: JSON.stringify({ event: { type: "advance-turn" } }),
  }), context);
  expect(advanced.status).toBe(200);
  const persisted = adminFirestore.transactionUpdate.mock.calls[0]?.[1].session;
  expect(getEnhancedTraitRank(persisted, "actor", "defense", "APARAR")).toBe(0);
  expect(getEnhancedTraitRank(persisted, "actor", "ability", "VIG")).toBe(0);
  expect(getEnhancedTraitRank(persisted, "actor", "ability", "INT")).toBe(1);

  // Replay a raw stale session against the persisted completed-turn ledger.
  const patch = adminFirestore.transactionUpdate.mock.calls[0]?.[1];
  adminFirestore.setStoredDocument({ ...patch, id: "encounter-1", adminId: "gm",
    participantUserIds: ["actor", "holder"], status: "active", tabletop: true, session: stale,
    createdAt: new Date(), updatedAt: new Date(), title: "Trait expiry" });
  const response = await read();
  expect(response.status).toBe(200);
  const replayed = (await response.json()).encounter.session;
  expect(getEnhancedTraitRank(replayed, "actor", "ability", "VIG")).toBe(0);
  expect(getEnhancedTraitRank(replayed, "actor", "defense", "APARAR")).toBe(0);
  expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(1);
});

it("drops a completed-turn Parry before the next hosted attack, not just on read", async () => {
  const { encounter, session, actor, holder } = disarmFixture();
  const state = { ...encounter, round: 2, activeParticipantId: "actor",
    participants: { ...encounter.participants, holder: { ...encounter.participants.holder, position: { x: 1, y: 0 } } },
    completedTurnRoundByParticipant: { holder: 2 } };
  const staleSession = setEnhancedTraitSources(session, "holder", [
    { powerId: "expired-parry", kind: "defense", pointsPerRank: 1, maintainedRound: 1, additions: [{ traitId: "APARAR", rank: 2 }] },
  ]);
  adminFirestore.setStoredDocument({ adminId: "gm", title: "Second turn", tabletop: true,
    participantUserIds: ["actor", "holder"], status: "active", version: 3, state, session: staleSession,
    createdAt: new Date(), updatedAt: new Date() });
  adminFirestore.setCharacterDocument(actor.userId, actor.id, { ...actor });
  adminFirestore.setCharacterDocument(holder.userId, holder.id, { ...holder,
    attributes: holder.attributes.map((entry) => entry.id === "LUT" ? { ...entry, value: 2 } : entry),
    defenses: { ...holder.defenses, aparar: 1 },
  });
  const headers = { Authorization: "Bearer trait-expiry", "Content-Type": "application/json" };
  const params = { params: Promise.resolve({ encounterId: "encounter-1" }) };
  const send = (extra: object = {}) => attack(new Request("http://test.invalid/damage", {
    method: "POST", headers, body: JSON.stringify({ powerId: "scene-ordinary-unarmed", effectId: "dano", targetId: "holder", ...extra }),
  }), params);
  const read = () => GET(new Request("http://test.invalid/events", { headers }), params);
  const privateReads = () => adminFirestore.transactionGet.mock.calls.filter(([ref]) => ref.path?.includes("/characters/"));
  adminFirestore.setIdentity({ uid: "outsider", admin: false });
  expect((await send()).status).toBe(403);
  // Generic event admission must also reject without touching private sheets.
  expect((await POST(new Request("http://test.invalid/events", {
    method: "POST", headers, body: JSON.stringify({ event: { type: "advance-turn" } }),
  }), params)).status).toBe(403);
  expect(privateReads()).toHaveLength(0);
  adminFirestore.setIdentity({ uid: "actor", admin: false });
  expect((await send({ extraEffortBonusVersion: 2 })).status).toBe(409);
  // The ordinary damage endpoint rejects a scoped maneuver-only field.
  expect((await send({ gmActiveSheetVersion: 3 })).status).toBe(400);
  expect(privateReads()).toHaveLength(0);

  const loaded = await read();
  expect(loaded.status).toBe(200);
  expect(getEnhancedTraitRank((await loaded.json()).encounter.session, "holder", "defense", "APARAR")).toBe(0);
  expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();

  const applied = await send();
  expect(applied.status).toBe(200);
  const body = await applied.json();
  expect(body.summary).toMatchObject({ defenseClass: 13 });
  expect(getEnhancedTraitRank(adminFirestore.transactionUpdate.mock.calls[0]?.[1].session, "holder", "defense", "APARAR")).toBe(0);
});


it("preserves a pending return for an unavailable bystander during a scoped maneuver", async () => {
  const { encounter, session } = disarmFixture();
  const dead = applySessionEvent(session, {
    type: "apply-condition",
    condition: { id: "bystander-death", conditionId: "morto", label: "Morto", participantId: "holder",
      components: ["condition"], source: "damage-resistance" },
  }).state;
  const pending = { participantId: "holder", deathConditionId: "bystander-death", powerId: "immortal",
    due: { dueRound: 1 }, limitationPending: false };
  const state = { ...encounter, activeParticipantId: "actor",
    immortality: { clock: { sceneSeconds: 0, round: 1 }, pending: [pending] } };
  adminFirestore.setStoredDocument({ adminId: "gm", title: "Scoped maneuver", tabletop: true, participantUserIds: [],
    status: "active", version: 3, state, session: dead, createdAt: new Date(), updatedAt: new Date() });
  damageEligibility.account.mockImplementation(async (_db, _transaction, owner) => {
    if (owner === "holder") throw new TabletopError(403, "unavailable");
  });
  resolveGmDefend.mockResolvedValue("actor");
  adminFirestore.setIdentity({ uid: "gm", admin: true });
  const send = () => POST(new Request("http://test.invalid/events", { method: "POST",
    headers: { Authorization: "Bearer fixture", "Content-Type": "application/json" },
    body: JSON.stringify({ event: { type: "begin-defend", participantId: "actor", expectedVersion: 3 } }),
  }), { params: Promise.resolve({ encounterId: "encounter-1" }) });
  const response = await send();
  expect(response.status, await response.clone().text()).toBe(200);
  expect(damageEligibility.sheet).not.toHaveBeenCalled();
  expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(1);
  const stored = adminFirestore.transactionUpdate.mock.calls[0]?.[1];
  expect(stored.state.participants.actor.defending).toBeTruthy();
  expect(stored.state.immortality.pending).toEqual([pending]);
  expect((stored.session ?? dead).participants.holder.conditions).toEqual(dead.participants.holder.conditions);
});

it("defers unavailable bystander traits without projecting or erasing them during a scoped maneuver", async () => {
  const { encounter, session } = disarmFixture();
  const pending = [{ powerId: "unavailable-source", kind: "defense" as const, pointsPerRank: 1 as const,
    maintainedRound: 1, additions: [{ traitId: "APARAR", rank: 2 }] }];
  const withTraits = setEnhancedTraitSources(session, "holder", pending);
  const state = { ...encounter, activeParticipantId: "actor" };
  adminFirestore.setStoredDocument({ adminId: "gm", title: "Scoped maneuver", tabletop: true, participantUserIds: [],
    status: "active", version: 3, state, session: withTraits, createdAt: new Date(), updatedAt: new Date() });
  damageEligibility.account.mockImplementation(async (_db, _transaction, owner) => {
    if (owner === "holder") throw new TabletopError(409, "unavailable");
  });
  resolveGmDefend.mockResolvedValue("actor");
  adminFirestore.setIdentity({ uid: "gm", admin: true });
  const response = await POST(new Request("http://test.invalid/events", { method: "POST",
    headers: { Authorization: "Bearer fixture", "Content-Type": "application/json" },
    body: JSON.stringify({ event: { type: "begin-defend", participantId: "actor", expectedVersion: 3 } }),
  }), { params: Promise.resolve({ encounterId: "encounter-1" }) });
  expect(response.status, await response.clone().text()).toBe(200);
  expect(damageEligibility.sheet).not.toHaveBeenCalled();
  expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(1);
  const stored = adminFirestore.transactionUpdate.mock.calls[0]?.[1];
  expect(stored.state.participants.actor.defending).toBeTruthy();
  expect(stored.session.participants.holder.activeEnhancedTraits).toEqual(pending);
  expect((await response.json()).encounter.session.participants.holder.activeEnhancedTraits).toBeUndefined();
});
