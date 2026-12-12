import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const fixture = vi.hoisted(() => {
  const update = vi.fn();
  const remove = vi.fn();
  const sheetScope = vi.fn();
  const applyDamage = vi.fn();
  const access = vi.fn();
  const transactionGet = vi.fn();
  const archives = vi.fn();
  const roll = vi.fn();
  const authority = { id: "interpose" };
  const encounter = { id: "mesa", collection: () => ({ doc: () => authority }) };
  const targetRef = { id: "target-sheet" };
  const table = {
    id: "mesa", title: "Mesa de teste", status: "active", tabletop: true,
    adminId: "host", participantUserIds: ["actor-owner", "target-owner"], version: 4,
    session: { participants: { source: {}, redirector: {}, target: {} } },
    state: {
      round: 1, started: true, activeParticipantId: "source",
      participants: {
        source: { id: "source", userId: "actor-owner", characterId: "source-sheet" },
        redirector: { id: "redirector", userId: "redirect-owner", characterId: "redirect-sheet" },
        target: { id: "target", userId: "target-owner", characterId: "target-sheet" },
      },
      interposeWindow: { id: "window-4", round: 1, eligibleIds: [], hit: { actorId: "source", targetId: "target" } },
    },
  };
  const receipt = { windowId: "window-4", gmId: "origin-gm", participantId: "redirector",
    ownerId: "redirect-owner", characterId: "redirect-sheet", attackActorId: "source",
    attackActorOwnerId: "actor-owner", attackActorSheetId: "source-sheet" };
  return { access, applyDamage, archives, authority, encounter, receipt, remove, roll,
    sheetScope, table, targetRef, transactionGet, update };
});

vi.mock("@/lib/firebaseAdmin", () => ({
  verifyIdToken: vi.fn(async () => ({ uid: "closing-gm", admin: true })),
  getAdminDb: () => ({
    collection: (name: string) => ({ doc: () => name === "encounters" ? fixture.encounter : ({
      collection: () => ({ doc: () => fixture.targetRef }),
    }) }),
    runTransaction: (fn: (transaction: unknown) => unknown) => fn({
      get: fixture.transactionGet, update: fixture.update, delete: fixture.remove,
    }),
  }),
}));
vi.mock("../../private-table-access", () => ({ assertTableAccess: vi.fn(), allowsTableAccess: fixture.access }));
vi.mock("@/lib/account-erasure-write-guard", () => ({
  assertAccountNotUnderErasure: vi.fn(), assertAccountsNotUnderErasure: vi.fn(),
}));
vi.mock("@/lib/tabletop-gm-active-sheet", () => ({
  readGmTabletopParticipantSheet: fixture.sheetScope,
  readOptionalGmTabletopSheet: async (_db: unknown, _tx: unknown, _gm: string, userId: string, id: string) =>
    ({ exists: true, id, data: () => ({ userId }) }),
  TABLETOP_GM_SHEET_UNAVAILABLE: "Ações indisponíveis.",
}));
vi.mock("../../encounter-document", () => ({
  mapStoredEncounter: (_id: string, row: unknown) => row, serializeEncounter: (row: unknown) => row,
}));
vi.mock("../../hosted-enhanced-traits", () => ({
  settleHostedEnhancedTraitSession: async (_db: unknown, _tx: unknown, _table: unknown, session: unknown) => session,
}));
vi.mock("../../hosted-immortality", () => ({
  settleHostedImmortality: async (_db: unknown, _tx: unknown, _table: unknown, encounter: unknown, session: unknown) =>
    ({ encounter, session }),
}));
vi.mock("@/lib/encounter-archive/storage", () => ({ prepareEncounterArchiveCapture: async () => fixture.archives }));
vi.mock("@/lib/mappers/character-mapper", () => ({
  mapFirestoreToCharacter: (id: string, data: object) => ({ id, ...data }),
}));
vi.mock("@/modules/check-resolution/application/retry-stable-d20", () => ({ createRetryStableD20: () => fixture.roll }));
vi.mock("@/modules/encounter-session-state/application/interpose-damage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/encounter-session-state/application/interpose-damage")>()),
  finishInterposeWindow: fixture.applyDamage,
}));

const request = (version = 4, windowId = "window-4") => POST(new Request("http://test.invalid/interpose", {
  method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer fixture" },
  body: JSON.stringify({ command: "finish", windowId, version }),
}), { params: Promise.resolve({ encounterId: "mesa" }) });

describe("delegated Interpose authority at settlement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fixture.access.mockResolvedValue(true);
    fixture.roll.mockReturnValue(8);
    fixture.transactionGet.mockImplementation(async (ref: object) => {
      if (fixture.update.mock.calls.length || fixture.remove.mock.calls.length) throw new Error("read after write");
      if (ref === fixture.encounter) return { exists: true, id: "mesa", data: () => ({ ...fixture.table }) };
      if (ref === fixture.authority) return { exists: true, data: () => fixture.receipt };
      if (ref === fixture.targetRef) return { exists: true, id: fixture.targetRef.id, data: () => ({ userId: "target-owner" }) };
      throw new Error("unknown document in synthetic transaction");
    });
    fixture.sheetScope.mockImplementation(async (_db, _tx, _table, _gm, id: "source" | "redirector") => {
      if (fixture.update.mock.calls.length || fixture.remove.mock.calls.length) throw new Error("sheet read after write");
      const p = fixture.table.state.participants[id];
      return { participantId: p.id, ownerId: p.userId, sheet: { id: p.characterId } };
    });
    fixture.applyDamage.mockImplementation((state, session) => {
      const { interposeWindow: _, ...closed } = state;
      return { encounter: closed, session: { ...session, syntheticDamageApplied: true } };
    });
  });

  it("binds a Redirect to both the delegated sheet and the frozen original actor before settlement", async () => {
    const response = await request();
    expect(response.status, await response.clone().text()).toBe(200);
    expect(fixture.sheetScope.mock.calls.map((call) => call.slice(3))).toEqual([
      ["origin-gm", "redirector"], ["origin-gm", "source"],
    ]);
    expect(fixture.applyDamage).toHaveBeenCalledOnce();
    expect(fixture.update).toHaveBeenCalledWith(fixture.encounter, expect.objectContaining({
      version: 5, session: expect.objectContaining({ syntheticDamageApplied: true }),
    }));
    expect(fixture.remove).toHaveBeenCalledTimes(1);
    expect(fixture.remove).toHaveBeenCalledWith(fixture.authority);
  });

  it.each(["redirector", "source"])("closes safely without resolving damage when %s becomes unavailable", async (gone) => {
    const original = fixture.sheetScope.getMockImplementation()!;
    fixture.sheetScope.mockImplementation((...args) => args[4] === gone ? Promise.resolve(null) : original(...args));
    const response = await request();
    expect(response.status, await response.clone().text()).toBe(200);
    expect(fixture.applyDamage).not.toHaveBeenCalled();
    expect(fixture.roll).not.toHaveBeenCalled();
    expect(fixture.archives).not.toHaveBeenCalled();
    expect(fixture.update).toHaveBeenCalledTimes(1);
    expect(fixture.update).toHaveBeenCalledWith(fixture.encounter, expect.objectContaining({ version: 5 }));
    const patch = fixture.update.mock.calls[0]?.[1];
    expect(patch.state.interposeWindow).toBeUndefined();
    expect(patch.session).toBeUndefined();
    expect(fixture.remove).toHaveBeenCalledTimes(1);
    expect(fixture.remove).toHaveBeenCalledWith(fixture.authority);
  });

  it("does not read or consume the receipt for a command bound to a stale table version", async () => {
    expect((await request(3)).status).toBe(409);
    expect(fixture.transactionGet).not.toHaveBeenCalledWith(fixture.authority);
    expect(fixture.applyDamage).not.toHaveBeenCalled();
    expect(fixture.update).not.toHaveBeenCalled();
    expect(fixture.remove).not.toHaveBeenCalled();
  });
});
