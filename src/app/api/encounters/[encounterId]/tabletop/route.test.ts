import { sceneAssetWriteFixture, sceneAssetWriteLocks, sceneAssetWrites } from "@/test/fixtures/tabletop-scene-asset-write-locks";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { canTakeInitiativeTurn } from "@/modules/encounter-state/domain/scene-summon-readiness";
import { applyEncounterEvent, createCharacterEncounterParticipantId, startEncounterStateWithInitiative } from "@/modules/encounter-state";
import { addTabletopCharacter } from "@/services/repository/tabletop-roster";
import { createEncounterDocument } from "@/services/repository/encounter-repo";

const state = vi.hoisted(() => ({
  getUserByEmail: vi.fn(),
  get: vi.fn(),
  update: vi.fn(),
  userGet: vi.fn(),
  checkAccount: vi.fn(),
  readOwnedSheet: vi.fn(),
  getAll: vi.fn(),
  txGetAll: vi.fn(),
  txOptions: vi.fn(),
  offers: new Map<string, { userId: string; characterId: string }>(),
  records: new Map<string, Record<string, unknown>>(),
}));

vi.mock("@/lib/firebaseAdmin", () => {
  const offerRef = (id: string) => ({
    id, get: async () => ({ id, exists: state.offers.has(id), data: () => state.offers.get(id) }),
  });
  const offers = (uid?: string) => ({
    doc: offerRef,
    where: (_field: string, _op: string, userId: string) => offers(userId),
    limit: () => offers(uid),
    get: async () => {
      const docs = Array.from(state.offers).filter(([, row]) => uid === undefined || uid === row.userId)
        .map(([id, row]) => ({ id, ref: offerRef(id), data: () => row }));
      return { docs, size: docs.length };
    },
  });
  const sheet = (ownerId: string, id: string) => ({
    id, path: ownerId + "/" + id,
    get: async () => ({ id, exists: state.records.has(ownerId + "/" + id), data: () => state.records.get(ownerId + "/" + id) }),
  });
  return {
  verifyIdToken: vi.fn(async (token: string) => ({ uid: token === "former-host" ? "host" : token, admin: token === "host" || token === "second-admin" })),
  getAdminAuth: () => ({
    getUserByEmail: state.getUserByEmail,
    getUsers: async (rows: { uid: string }[]) => ({
      users: rows.filter(({ uid }) => uid !== "missing-auth").map(({ uid }) => ({ uid, customClaims: { admin: uid === "host" || uid === "second-admin" } })),
    }),
  }),
  getAdminDb: () => ({
    getAll: state.getAll,
    collection: (name: string) => ({
      doc: (id: string) => ({
        id, get: name === "users" ? state.userGet : name === "privateAccountPrivilegeMutations" ? async () => ({ exists: false }) : state.get,
        collection: () => name === "users" ? { doc: (key: string) => sheet(id, key) } : offers(),
      }),
    }),
    runTransaction: (fn: (tx: unknown) => unknown, options?: unknown) => {
      state.txOptions(options);
      return fn({
      getAll: state.txGetAll,
      get: (ref: { get: () => unknown }) => ref.get(),
      update: state.update,
      set: (ref: { id: string }, value: { userId: string; characterId: string }) => state.offers.set(ref.id, value),
      delete: (ref: { id: string }) => state.offers.delete(ref.id),
      });
    },
  }),
  };
});
vi.mock("@/lib/account-erasure-write-guard", () => ({
  ACCOUNT_PRIVILEGE_MUTATIONS_COLLECTION: "privateAccountPrivilegeMutations",
  assertAccountNotUnderErasure: vi.fn(),
  assertAccountsNotUnderErasure: vi.fn(),
}));

vi.mock("@/lib/tabletop-account-access", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/tabletop-account-access")>(),
  assertEligibleTabletopAccount: state.checkAccount,
  readTabletopOwnedSheet: state.readOwnedSheet,
  canReadTabletopOwnedSheet: async (_db: unknown, _tx: unknown, owner: string, actor: string, data: Record<string, unknown> | undefined) =>
    data?.userId === owner && (owner === actor || (!data.adminHidden && !data.fixtureHiddenAncestor)),
}));

import { TabletopError } from "@/services/repository/tabletop-roster";
import { GET, POST } from "./route";

const context = { params: Promise.resolve({ encounterId: "table" }) };
const request = (uid: string, body?: object) => new Request("https://midnight.test/tabletop", {
  method: body ? "POST" : "GET",
  headers: { Authorization: "Bearer " + uid },
  ...(body ? { body: JSON.stringify(body) } : {}),
});

describe("tabletop membership", () => {
  let document: ReturnType<typeof createEncounterDocument>;

  beforeEach(() => {
    vi.clearAllMocks();
    state.offers.clear();
    state.records.clear();
    state.checkAccount.mockImplementation(async (_db, _tx, uid: string) => ({
      administrator: uid === "host" || uid === "second-admin",
    }));
    state.readOwnedSheet.mockImplementation(async (_db, _tx, owner: string, id: string, actor: string) => {
      const stored = state.records.get(owner + "/" + id);
      if (!stored || stored.userId !== owner || (actor !== owner && (stored.adminHidden || stored.fixtureHiddenAncestor))) throw new TabletopError(404, "Not available");
      return { id, exists: true, data: () => stored };
    });
    document = createEncounterDocument({ title: "Table", tabletop: true, participants: [] }, "table", "host");
    state.get.mockImplementation(async () => ({ id: "table", exists: true, data: () => document }));
    state.update.mockImplementation((_ref, patch) => { document = { ...document, ...patch }; });
    state.userGet.mockResolvedValue({ exists: true, data: () => ({ disabled: false }) });
    state.txGetAll.mockImplementation((...refs: { get: () => unknown }[]) => Promise.all(refs.map((ref) => ref.get())));
    state.getAll.mockImplementation((...refs: { id?: string; path?: string; get: () => unknown }[]) =>
      refs[0]?.path
        ? Promise.all(refs.map((ref) => ref.get()))
        : Promise.resolve(refs.map(({ id }) => ({ id, data: () => ({ displayName: id === "host" ? "Mestre" : "Guest", email: "changed@example.test" }) }))),
    );
  });

  it("persists GM-only combat withdrawal without changing placement or session", async () => {
    document = { ...document, participantUserIds: ["guest"] };
    const profile = (id: string, agility: number) => ({ id, agility, dodge: agility, awareness: 0, improvedInitiativeRanks: 0 });
    document = addTabletopCharacter(document, { userId: "host", characterId: "first", label: "First", initiative: 0,
      initiativeProfile: profile(createCharacterEncounterParticipantId("host", "first"), 5) }, { x: 0, y: 0 });
    document = addTabletopCharacter(document, { userId: "guest", characterId: "second", label: "Second", initiative: 0,
      initiativeProfile: profile(createCharacterEncounterParticipantId("guest", "second"), 0) }, { x: 10, y: 0 });
    document = { ...document, state: startEncounterStateWithInitiative(document.state, () => 10).state };
    const id = Object.values(document.state.participants).find((row) => row.label === "Second")!.id;
    const payload = { type: "leave-combat", participantId: id, expectedVersion: document.version };
    const oldSession = document.session;
    expect((await POST(request("guest", payload), context)).status).toBe(403);
    expect(state.update).not.toHaveBeenCalled();
    expect((await POST(request("host", { ...payload, expectedVersion: document.version - 1 }), context)).status).toBe(409);
    expect((await POST(request("host", payload), context)).status).toBe(200);
    expect(document.state.participants[id]).toMatchObject({ sceneOnly: true, combatWithdrawn: { round: document.state.round }, position: { x: 10, y: 0 } });
    expect(canTakeInitiativeTurn(document.state, id)).toBe(false);
    expect(document.session).toBe(oldSession);
    expect((await POST(request("host", { ...payload, type: "join-combat", expectedVersion: document.version }), context)).status).toBe(200);
    expect(canTakeInitiativeTurn(document.state, id)).toBe(true);
    expect(document.state.participants[id].position).toEqual({ x: 10, y: 0 });
    expect(document.participantUserIds).toEqual(["guest"]);
  });

  it("persists table-local marker updates without adding combatants or changing access", async () => {
    document = { ...document, participantUserIds: ["guest"] };
    const payload = { type: "place-scene-note", expectedVersion: 1, color: "green", position: { x: 0, y: 0 } };
    const unauthorized = await POST(request("guest", payload), context);
    expect(unauthorized.status).toBe(403);
    expect(state.update).not.toHaveBeenCalled();
    const result = await POST(request("second-admin", payload), context);
    expect(result.status).toBe(200);
    const note = document.state.tabletopAssets?.markers[0];
    expect(note).toMatchObject({ kind: "note", color: "green", text: "" });
    expect(document.participantUserIds).toEqual(["guest"]);
    expect(document.state.participants).toEqual({});
    expect(document.state.initiativeOrder).toEqual([]);
    expect(await result.json()).toMatchObject({ encounter: { state: { tabletopAssets: { markers: [note] } } } });
    const edit = { type: "edit-scene-note", markerId: note!.id, text: "Entrada", expectedVersion: 2 };
    expect((await POST(request("host", edit), context)).status).toBe(200);
    expect((await POST(request("second-admin", { ...edit, text: "Outro" }), context)).status).toBe(409);
    expect(document.state.tabletopAssets?.markers[0]).toMatchObject({ text: "Entrada" });
  });

  it.each(sceneAssetWriteLocks)("rejects all scene asset writes while $message", async ({ patch, message }) => {
    document.state = { ...document.state, ...patch, tabletopAssets: sceneAssetWriteFixture };
    const original = JSON.stringify(document);
    for (const command of sceneAssetWrites(document.version)) {
      const response = await POST(request("host", command), context);
      expect(response.status, command.type).toBe(409);
      expect((await response.json()).message, command.type).toMatch(message);
    }
    expect(state.update).not.toHaveBeenCalled();
    expect(JSON.stringify(document)).toBe(original);
  });

  it("hides historical admin access from the roster and keeps independent GM access", async () => {
    expect((await GET(request("second-admin"), context)).status).toBe(200);
    document = { ...document, participantUserIds: ["host", "second-admin", "guest", "missing-auth"] };
    const roster = await GET(request("second-admin"), context);
    expect(await roster.json()).toEqual({ guests: [{ label: "Guest", userId: "guest" }] });
    expect((await GET(request("outsider"), context)).status).toBe(403);
    expect((await GET(request("guest"), context)).status).toBe(200);
    expect((await POST(request("host", { type: "revoke", userId: "second-admin" }), context)).status).toBe(409);
    expect(state.update).not.toHaveBeenCalled();
  });

  it("rejects current admins in the legacy email invitation path", async () => {
    state.getUserByEmail.mockResolvedValueOnce({ uid: "second-admin", disabled: false, emailVerified: true });
    const rejected = await POST(request("host", { type: "invite", email: "other@example.test" }), context);
    expect(rejected.status).toBe(409);
    expect(state.update).not.toHaveBeenCalled();
  });

  it("revokes by the stored UID even after the invited email stops resolving", async () => {
    state.getUserByEmail.mockResolvedValueOnce({ uid: "stable-guest", disabled: false, emailVerified: true });
    const invited = await POST(request("host", { type: "invite", email: "before@example.test" }), context);
    expect(invited.status).toBe(200);
    expect(state.checkAccount).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ update: state.update }), "stable-guest");
    expect(document.participantUserIds).toEqual(["stable-guest"]);

    state.getUserByEmail.mockRejectedValue({ code: "auth/user-not-found" });
    const roster = await GET(request("host"), context);
    expect(await roster.json()).toEqual({ guests: [{ label: "Guest", userId: "stable-guest" }] });
    const revoked = await POST(request("host", { type: "revoke", userId: "stable-guest" }), context);
    expect(revoked.status).toBe(200);
    expect(document.participantUserIds).toEqual([]);
    expect(state.getUserByEmail).toHaveBeenCalledTimes(1);
    expect(state.getUserByEmail).toHaveBeenCalledWith("before@example.test");
  });

  it("returns only display names and roster IDs to an invited non-admin", async () => {
    document.participantUserIds = ["stable-guest"];
    const roster = await GET(request("stable-guest"), context);
    expect(roster.status).toBe(200);
    expect(await roster.json()).toEqual({ guests: [{ label: "Guest", userId: "stable-guest" }] });
  });

  it("allows only a GM to remove a version-matched piece and keeps the account and sheet", async () => {
    document.participantUserIds = ["guest"];
    document = addTabletopCharacter(document, { userId: "guest", characterId: "hero", label: "Guest hero", initiative: 3 }, { x: 5, y: 0 });
    const participantId = Object.keys(document.state.participants)[0];
    const remove = { type: "remove-piece", participantId, expectedVersion: document.version };
    expect((await POST(request("guest", remove), context)).status).toBe(403);
    expect((await POST(request("second-admin", { ...remove, expectedVersion: 999 }), context)).status).toBe(409);
    expect(state.update).not.toHaveBeenCalled();
    expect((await POST(request("second-admin", remove), context)).status).toBe(200);
    expect(document.state.participants[participantId]).toBeUndefined();
    expect(document.session!.participants[participantId]).toBeUndefined();
    expect(document.participantUserIds).toEqual(["guest"]);
    expect(state.update).toHaveBeenCalledTimes(1);
  expect(state.update).toHaveBeenCalledWith(expect.anything(), expect.not.objectContaining({ participantUserIds: expect.anything() }));
  });

  it("allows a second admin to remove the table but denies its former creator without the claim", async () => {
    const removal = { type: "remove-table", expectedVersion: document.version };
    expect((await POST(request("former-host", removal), context)).status).toBe(403);
    expect((await POST(request("second-admin", { ...removal, expectedVersion: 99 }), context)).status).toBe(409);
    expect(state.update).not.toHaveBeenCalled();
    expect((await POST(request("second-admin", removal), context)).status).toBe(200);
    expect(document.status).toBe("ended");
    expect(document.adminId).toBe("host");
  });

  it("does not expose the access list or report a fake revocation", async () => {
    expect((await GET(request("other"), context)).status).toBe(403);
    expect((await POST(request("other", { type: "revoke", userId: "host" }), context)).status).toBe(403);
    expect((await POST(request("host", { type: "revoke", userId: "unknown" }), context)).status).toBe(404);
    expect(state.getAll).not.toHaveBeenCalled();
    expect(state.update).not.toHaveBeenCalled();
  });

  it("lists only explicitly offered sheets and lets a current noncreator GM place one without taking ownership", async () => {
    document.participantUserIds = ["guest", "other-guest"];
    for (const id of ["offered", "private"]) {
      state.records.set("guest/" + id, { userId: "guest", identity: { heroName: "Name " + id }, version: 1 });
    }
    const offer = { type: "offer-sheet", characterId: "offered" };
    const position = { x: 10, y: -5 };
    const addCommand = () => ({ type: "add-offered-sheet", userId: "guest", characterId: "offered", position, expectedVersion: document.version });
    const list = (uid: string) => GET(new Request("https://midnight.test/tabletop?sheets=1", {
      headers: { Authorization: "Bearer " + uid },
    }), context);
    expect((await POST(request("outsider", offer), context)).status).toBe(403);
    expect((await POST(request("second-admin", offer), context)).status).toBe(403);
    expect((await POST(request("host", addCommand()), context)).status).toBe(404);
    expect((await POST(request("other-guest", offer), context)).status).toBe(404);
    expect((await POST(request("guest", offer), context)).status).toBe(200);
    expect(await (await list("host")).json()).toEqual({
      offers: [{ userId: "guest", characterId: "offered", label: "Name offered" }],
    });
    expect(await (await list("second-admin")).json()).toEqual({
      offers: [{ userId: "guest", characterId: "offered", label: "Name offered" }],
    });
    expect(state.txOptions).toHaveBeenLastCalledWith({ readOnly: true });
    expect(state.txGetAll).toHaveBeenCalled();
    expect(state.getAll).not.toHaveBeenCalled();
    expect(await (await list("other-guest")).json()).toEqual({ offers: [] });
    expect((await list("outsider")).status).toBe(403);
    expect((await list("former-host")).status).toBe(403);
    expect((await POST(request("former-host", addCommand()), context)).status).toBe(403);
    expect((await POST(request("other-guest", addCommand()), context)).status).toBe(403);
    expect((await POST(request("host", { ...addCommand(), characterId: "private" }), context)).status).toBe(404);
    expect((await POST(request("guest", { type: "withdraw-sheet", characterId: "offered" }), context)).status).toBe(200);
    expect((await POST(request("host", addCommand()), context)).status).toBe(404);
    expect((await POST(request("guest", offer), context)).status).toBe(200);
    const beforePlacement = document.version;
    const writes = state.update.mock.calls.length;
    expect((await POST(request("second-admin", { ...addCommand(), expectedVersion: beforePlacement - 1 }), context)).status).toBe(409);
    expect((await POST(request("second-admin", addCommand()), context)).status).toBe(200);
    expect(document.version).toBe(beforePlacement + 1);
    expect(state.update.mock.calls).toHaveLength(writes + 1);
    expect(Object.values(document.state.participants)).toEqual([expect.objectContaining({
      userId: "guest", characterId: "offered", label: "Name offered", position,
    })]);
    expect(await (await list("host")).json()).toEqual({ offers: [] });
  });
  it("places an unshared nonmember sheet once in a running combat without granting table access or a turn", async () => {
    document = addTabletopCharacter(document, { userId: "host", characterId: "lead", label: "Lead", initiative: 10 }, { x: 0, y: 0 });
    document.state = applyEncounterEvent(document.state, { type: "start-encounter" }).state;
    const { activeParticipantId, initiativeOrder } = document.state;
    const owner = "nonmember";
    state.records.set(owner + "/unshared", { userId: owner, identity: { heroName: "Eco" }, version: 1 });
    const cmd = { type: "add-account-sheet", userId: owner, characterId: "unshared", position: { x: 10, y: 0 }, expectedVersion: document.version };
    expect((await POST(request("other-guest", cmd), context)).status).toBe(403);
    expect((await POST(request("host", { ...cmd, expectedVersion: cmd.expectedVersion - 1 }), context)).status).toBe(409);
    expect(state.checkAccount).not.toHaveBeenCalled();
    expect(state.readOwnedSheet).not.toHaveBeenCalled();
    expect((await POST(request("host", { ...cmd, position: { x: 0, y: 0 } }), context)).status).toBe(409);
    expect(state.update).not.toHaveBeenCalled();
    expect((await POST(request("second-admin", cmd), context)).status).toBe(200);
    expect(document.participantUserIds).not.toContain(owner);
    expect(document.state.activeParticipantId).toBe(activeParticipantId);
    expect(document.state.initiativeOrder.filter((id) => canTakeInitiativeTurn(document.state, id))).toEqual(initiativeOrder);
    expect(Object.values(document.state.participants)).toContainEqual(expect.objectContaining({
      userId: owner, characterId: "unshared", sceneOnly: true, position: cmd.position,
    }));
    expect((await POST(request("host", { ...cmd, expectedVersion: document.version }), context)).status).toBe(409);
    expect(state.update).toHaveBeenCalledTimes(1);
  });

  it("consumes only the matching offer when the GM stages an offered sheet via account lookup", async () => {
    document.participantUserIds = ["guest"];
    for (const characterId of ["selected", "other"]) {
      state.offers.set("character:guest:" + characterId, { userId: "guest", characterId });
      state.records.set("guest/" + characterId, { userId: "guest", identity: { heroName: "Eco" }, version: 1 });
    }
    const command = { type: "add-account-sheet", userId: "guest", characterId: "selected", position: { x: 5, y: 0 }, expectedVersion: document.version };
    expect((await POST(request("host", command), context)).status).toBe(200);
    expect([...state.offers.keys()]).toEqual(["character:guest:other"]);
    expect(document.participantUserIds).toEqual(["guest"]);
    expect(state.update).toHaveBeenCalledTimes(1);
  });

  it("rejects frozen owners, hidden sheets and a revoked live GM claim before placement", async () => {
    state.records.set("another/sheet", { userId: "another", identity: { heroName: "Eco" }, version: 1 });
    const cmd = { type: "add-account-sheet", userId: "another", characterId: "sheet", position: { x: 10, y: 0 }, expectedVersion: document.version };
    state.checkAccount.mockImplementationOnce(async () => ({ administrator: false }));
    expect((await POST(request("host", cmd), context)).status).toBe(403);
    expect(state.readOwnedSheet).not.toHaveBeenCalled();

    state.checkAccount.mockImplementationOnce(async () => ({ administrator: true }))
      .mockRejectedValueOnce(new TabletopError(409, "Account frozen"));
    expect((await POST(request("host", cmd), context)).status).toBe(409);
    expect(state.readOwnedSheet).not.toHaveBeenCalled();
    state.records.set("another/sheet", { userId: "another", version: 1, adminHidden: true });
    expect((await POST(request("host", cmd), context)).status).toBe(404);
    expect(state.update).not.toHaveBeenCalled();
    state.records.set("another/sheet", { userId: "another", version: 1, fixtureHiddenAncestor: true });
    expect((await POST(request("host", cmd), context)).status).toBe(404);
    expect(state.readOwnedSheet).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), "another", "sheet", "host");
    expect(state.update).not.toHaveBeenCalled();
  });

  it("keeps frozen accounts out of the offered tray and blocks positioning an existing unstaged piece", async () => {
    document.participantUserIds = ["guest"];
    document = addTabletopCharacter(document, { userId: "guest", characterId: "unstaged", label: "Unstaged", initiative: 10 });
    state.offers.set("offered", { userId: "guest", characterId: "offered" });
    state.records.set("guest/offered", { userId: "guest", identity: { heroName: "Offer" }, version: 1 });
    state.checkAccount.mockImplementation(async (_db, _tx, uid: string) => {
      if (uid === "guest") throw new TabletopError(409, "Account frozen");
      return { administrator: true };
    });
    const response = await GET(new Request("https://midnight.test/tabletop?sheets=1", {
      headers: { Authorization: "Bearer host" },
    }), context);
    expect(await response.json()).toEqual({ offers: [] });
    expect(state.txGetAll).not.toHaveBeenCalled();
    const [participantId] = Object.keys(document.state.participants);
    expect((await POST(request("host", { type: "place-existing-piece", participantId, position: { x: 10, y: 0 }, expectedVersion: document.version }), context)).status).toBe(409);
    expect(state.update).not.toHaveBeenCalled();
  });

  it("only lets the GM end a current battle and persists the same playable scene", async () => {
    document = addTabletopCharacter(document, { userId: "host", characterId: "lead", label: "Lead", initiative: 10 });
    document.participantUserIds = ["guest"];
    document.state = applyEncounterEvent(document.state, { type: "start-encounter" }).state;
    const actor = document.state.activeParticipantId!;
    document.session = { ...document.session!, participants: { ...document.session!.participants, [actor]: {
      ...document.session!.participants[actor], damage: 3,
      attackTradeoffStance: { maneuver: "all-out", amount: 2 },
    } } };
    const version = document.version;
    const end = { type: "end-combat", expectedVersion: version };
    expect((await POST(request("guest", end), context)).status).toBe(403);
    expect((await POST(request("former-host", end), context)).status).toBe(403);
    expect((await POST(request("host", { ...end, expectedVersion: version - 1 }), context)).status).toBe(409);
    expect(state.update).not.toHaveBeenCalled();
    expect((await POST(request("second-admin", end), context)).status).toBe(200);
    expect(document).toMatchObject({ status: "active", version: version + 1,
      state: { started: false, activeParticipantId: null, actionsByParticipant: {} }, participantUserIds: ["guest"] });
    expect(Object.values(document.state.participants)).toEqual([expect.objectContaining({ characterId: "lead" })]);
    expect(document.session?.participants[actor]).toMatchObject({ damage: 3 });
    expect(document.session?.participants[actor].attackTradeoffStance).toBeUndefined();
    expect((await POST(request("host", end), context)).status).toBe(409);
    expect(state.update).toHaveBeenCalledTimes(1);
  });

});
