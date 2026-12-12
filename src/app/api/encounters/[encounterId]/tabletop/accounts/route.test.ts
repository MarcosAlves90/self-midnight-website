import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { createEncounterDocument, type EncounterDocument } from "@/services/repository/encounter-repo";

const mocks = vi.hoisted(() => ({
  profiles: new Map<string, Record<string, unknown>>(),
  auth: new Map<string, { uid: string; disabled: boolean; displayName?: string; email?: string; customClaims?: { admin: boolean } }>(),
  rows: new Map<string, Record<string, unknown>>(),
  update: vi.fn(), lookup: vi.fn(), access: vi.fn(),
  read: vi.fn(), pageReads: vi.fn(), ownerReads: vi.fn(),
}));

vi.mock("@/lib/firebaseAdmin", () => {
  function collection(path: string) {
    const query = (cursor?: string, size?: number) => ({
      path, cursor, size,
      orderBy: () => query(cursor, size), select: () => query(cursor, size),
      startAfter: (value: string) => query(value, size), limit: (value: number) => query(cursor, value),
    });
    return { ...query(), doc: (id: string) => {
      const key = path + "/" + id;
      return { id, path: key, collection: (child: string) => collection(key + "/" + child) };
    }};
  }
  function snapshot(path: string, id: string) {
    const data = path.startsWith("users/") && path.split("/").length === 2
      ? mocks.profiles.get(id) : mocks.rows.get(path);
    return { id, ref: { path }, exists: data !== undefined, data: () => data };
  }
  function collectionGroup(name: string) {
    const build = (cursor?: string, size?: number, fields?: string[]) => ({
      path: "group:" + name, cursor, size, fields,
      orderBy: () => build(cursor, size, fields),
      select: (...mask: string[]) => build(cursor, size, mask),
      startAfter: ({ path }: { path: string }) => build(path, size, fields),
      limit: (limit: number) => build(cursor, limit, fields),
    });
    return build();
  }
  async function get(ref: { path: string; id?: string; cursor?: string; size?: number; fields?: string[] }) {
    mocks.read(ref.path);
    if (ref.id) return snapshot(ref.path, ref.id);
    if (ref.path === "group:characters") {
      const page = [...mocks.rows.keys()].sort()
        .filter((key) => key.split("/").at(-2) === "characters" && (!ref.cursor || key > ref.cursor))
        .slice(0, ref.size);
      mocks.pageReads(page.length, ref.fields);
      return { docs: page.map((path) => snapshot(path, path.split("/").at(-1)!)) };
    }
    if (ref.path === "users") return { docs: [...mocks.profiles.keys()].sort().filter((id) => !ref.cursor || id > ref.cursor)
      .slice(0, ref.size).map((id) => snapshot("users/" + id, id)) };
    const docs = Array.from(mocks.rows.keys()).filter((key) =>
      key.startsWith(ref.path + "/") && !key.slice(ref.path.length + 1).includes("/"))
      .map((key) => snapshot(key, key.split("/").at(-1)!));
    return { docs, empty: !docs.length };
  }
  return {
    verifyIdToken: (token: string) => mocks.access(token),
    getAdminAuth: () => ({
      getUserByEmail: mocks.lookup,
      listUsers: async (size: number, token?: string) => {
        const offset = token ? Number(token) : 0;
        if (!Number.isSafeInteger(offset)) throw { code: "auth/invalid-page-token" };
        const accounts = [...mocks.auth.values()].sort((a, b) => a.uid.localeCompare(b.uid));
        return { users: accounts.slice(offset, offset + size), pageToken: offset + size < accounts.length ? String(offset + size) : undefined };
      },
      getUser: async (uid: string) => {
        mocks.ownerReads(uid);
        const account = mocks.auth.get(uid);
        if (account) return account;
        throw { code: "auth/user-not-found" };
      },
    }),
    getAdminDb: () => ({
      collection, collectionGroup, doc: (path: string) => ({ path }),
      runTransaction: (operation: (tx: unknown) => unknown) =>
        operation({ get, getAll: (...refs: { path: string; id: string }[]) => Promise.all(refs.map(get)), update: mocks.update }),
    }),
  };
});

import { POST } from "./route";

const tablePath = "encounters/table";
const ctx = { params: Promise.resolve({ encounterId: "table" }) };
const send = (token: string | undefined, body: unknown) => POST(new Request("https://midnight.test/tabletop/accounts", {
  method: "POST",
  headers: token ? { Authorization: "Bearer " + token } : {},
  body: JSON.stringify(body),
}), ctx);

afterEach(() => vi.unstubAllEnvs());

describe("GM account actions", () => {
  function stored(): EncounterDocument { return mocks.rows.get(tablePath) as unknown as EncounterDocument; }
  const lookup = { action: "find", email: "guest@example.test" };
  const add = { action: "add", userId: "guest" };
  const sheets = { action: "sheets", userId: "guest" };
  const sheet = { action: "sheet", userId: "guest", characterId: "hero" };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("FIREBASE_PRIVATE_KEY", "local test credential");
    mocks.rows.clear(); mocks.profiles.clear(); mocks.auth.clear();
    const initial = createEncounterDocument({ title: "GM table", tabletop: true, participants: [] }, "table", "gm");
    mocks.rows.set(tablePath, initial as unknown as Record<string, unknown>);
    mocks.update.mockImplementation((ref: { path: string }, value: object) => {
      mocks.rows.set(ref.path, { ...mocks.rows.get(ref.path), ...value });
    });
    mocks.access.mockImplementation(async (token: string) => ({ uid: token, admin: token === "gm" }));
    mocks.auth.set("gm", { uid: "gm", disabled: false, customClaims: { admin: true } });
    mocks.auth.set("guest", { uid: "guest", disabled: false });
    mocks.profiles.set("guest", { displayName: "Conta de teste", email: "never-return@example.test", privateMarker: "private" });
    mocks.lookup.mockImplementation(async (email: string) => {
      if (email === "guest@example.test") return mocks.auth.get("guest");
      throw { code: "auth/user-not-found" };
    });
  });

  it("returns only the granted active participant on the current table version", async () => {
    const table = createEncounterDocument({ title: "GM table", tabletop: true, participants: [
      { participantId: "active-piece", userId: "guest", characterId: "hero", label: "Hero", initiative: 10 },
    ] }, "table", "gm");
    const state = applyEncounterEvent(table.state, { type: "start-encounter" }).state;
    mocks.rows.set(tablePath, { ...table, participantUserIds: [], state });
    const path = "users/guest/characters/hero";
    mocks.rows.set(path, { userId: "guest", privateMarker: "never return" });
    const probe = { action: "gm-active-sheet", expectedVersion: table.version };
    const response = await send("gm", probe);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ participantId: "active-piece" });

    expect((await send("guest", probe)).status).toBe(403);
    expect(await (await send("gm", { ...probe, expectedVersion: table.version + 1 })).json())
      .toEqual({ participantId: null });
    mocks.rows.set(path, { userId: "guest", adminHidden: true });
    expect(await (await send("gm", probe)).json()).toEqual({ participantId: null });
    mocks.rows.set(path, { userId: "guest", folderId: "nested" });
    mocks.rows.set("users/guest/folders/nested", { parentId: "private" });
    mocks.rows.set("users/guest/folders/private", { adminHidden: true });
    expect(await (await send("gm", probe)).json()).toEqual({ participantId: null });
    mocks.rows.set(path, { userId: "guest" });
    mocks.auth.set("guest", { uid: "guest", disabled: true });
    expect(await (await send("gm", probe)).json()).toEqual({ participantId: null });
    mocks.auth.set("guest", { uid: "guest", disabled: false });
    mocks.auth.set("gm", { uid: "gm", disabled: false });
    expect(await (await send("gm", probe)).json()).toEqual({ participantId: null });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("resolves only a placed visible sheet for a GM outside combat, without changing table state", async () => {
    const table = createEncounterDocument({ title: "Free scene", tabletop: true, participants: [
      { participantId: "guest-piece", userId: "guest", characterId: "hero", label: "Hero", initiative: 0 },
    ] }, "table", "gm");
    table.state.participants["guest-piece"].position = { x: 0, y: 0 };
    mocks.rows.set(tablePath, { ...table, participantUserIds: [] });
    const path = "users/guest/characters/hero";
    mocks.rows.set(path, { userId: "guest", privateMarker: "never return" });
    const probe = { action: "gm-sheet-perspective", participantId: "guest-piece", expectedVersion: table.version };
    const response = await send("gm", probe);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ participantId: "guest-piece" });
    expect(await (await send("gm", { ...probe, expectedVersion: table.version + 1 })).json()).toEqual({ participantId: null });
    expect(await (await send("gm", { ...probe, participantId: "unknown" })).json()).toEqual({ participantId: null });
    expect((await send("guest", probe)).status).toBe(403);
    expect((await send("gm", { ...probe, userId: "guest" })).status).toBe(400);
    mocks.rows.set(path, { userId: "guest", adminHidden: true });
    expect(await (await send("gm", probe)).json()).toEqual({ participantId: null });
    mocks.rows.set(path, { userId: "guest", folderId: "hidden-folder" });
    mocks.rows.set("users/guest/folders/hidden-folder", { adminHidden: true });
    expect(await (await send("gm", probe)).json()).toEqual({ participantId: null });
    mocks.rows.set(path, { userId: "guest" });
    mocks.auth.set("guest", { uid: "guest", disabled: true });
    expect(await (await send("gm", probe)).json()).toEqual({ participantId: null });
    mocks.auth.set("guest", { uid: "guest", disabled: false });
    table.state.participants["guest-piece"].position = undefined;
    expect(await (await send("gm", probe)).json()).toEqual({ participantId: null });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("excludes admins, existing members and unavailable accounts only from invitations", async () => {
    mocks.auth.set("other-gm", { uid: "other-gm", disabled: false, customClaims: { admin: true } });
    mocks.auth.set("existing", { uid: "existing", disabled: false });
    mocks.auth.set("frozen", { uid: "frozen", disabled: true });
    mocks.rows.set(tablePath, { ...stored(), participantUserIds: ["existing"] });

    const request = { action: "invite-directory", query: "" };
    const candidates = await send("gm", request);
    expect(await candidates.json()).toEqual({ accounts: [
      { userId: "guest", displayName: "Conta de teste", identifier: expect.any(String), member: false },
    ] });
    const general = await (await send("gm", { action: "directory", query: "" })).json();
    expect(general.accounts).toEqual(expect.arrayContaining([expect.objectContaining({ userId: "other-gm" })]));

    // The account is promoted between search and confirmation.
    mocks.auth.set("guest", { uid: "guest", disabled: false, customClaims: { admin: true } });
    const rejected = await send("gm", add);
    expect(rejected.status).toBe(409);
    expect((await rejected.json()).message).toMatch(/Administradores/);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("projects non-member sheet previews while honoring all existing visibility rules", async () => {
    mocks.auth.set("frozen", { uid: "frozen", disabled: true });
    mocks.auth.set("other-gm", { uid: "other-gm", disabled: false, customClaims: { admin: true } });
    mocks.profiles.set("other-gm", { displayName: "Mestre alternativo" });
    mocks.rows.set("users/other-gm/folders/private", { adminHidden: true });
    mocks.rows.set("users/other-gm/folders/inherited", { parentId: "private" });
    for (const [uid, id, extras] of [
      ["guest", "shown", { powers: [{ name: "private-source" }], identity: { heroName: "Lótus" } }],
      ["other-gm", "hidden-direct", { adminHidden: true }],
      ["other-gm", "hidden-inherited", { folderId: "inherited" }],
      ["other-gm", "spoofed-owner", { userId: "guest" }],
      ["frozen", "hidden-frozen", {}],
      ["gm", "own-hidden", { adminHidden: true }],
    ] as const) mocks.rows.set(`users/${uid}/characters/${id}`, Object.assign({ userId: uid, identity: { heroName: id } }, extras));
    const response = await send("gm", { action: "piece-catalog", query: "" });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const result = await response.json();
    expect(result.sheets.map((row: { characterId: string }) => row.characterId).sort()).toEqual(["own-hidden", "shown"]);
    expect(result.sheets.find((row: { characterId: string }) => row.characterId === "shown")).toMatchObject({
      userId: "guest", displayName: "Conta de teste", label: "Lótus",
    });
    expect(JSON.stringify(result)).not.toMatch(/private-source|example.test|hidden-inherited|hidden-frozen/);
    expect(mocks.pageReads).toHaveBeenCalledWith(6, expect.arrayContaining(["adminHidden", "identity.heroName"]));
    expect(mocks.pageReads.mock.calls[0][1]).not.toContain("powers");
    expect((await send("guest", { action: "piece-catalog", query: "" })).status).toBe(403);
  });

  it("visits one projected page for an unfiltered large catalog and ignores unrelated combat data", async () => {
    for (let n = 0; n < 1200; n++) {
      const id = `sheet-${String(n).padStart(4, "0")}`;
      mocks.rows.set(`users/guest/characters/${id}`, { userId: "guest", name: id, powers: Array(40).fill("not part of response") });
    }
    const request = { action: "piece-catalog", query: "" };
    const first = await (await send("gm", request)).json();
    expect(first.sheets).toHaveLength(24);
    expect(mocks.pageReads).toHaveBeenCalledTimes(1);
    expect(mocks.pageReads.mock.calls[0][0]).toBe(25);
    expect(mocks.ownerReads.mock.calls.filter(([id]) => id === "guest")).toHaveLength(1);
    const next = await (await send("gm", { ...request, cursor: first.nextCursor })).json();
    expect(next.sheets).toHaveLength(24);
    expect(new Set([...first.sheets, ...next.sheets].map((row) => row.characterId)).size).toBe(48);
    expect((await send("gm", { ...request, query: "new search", cursor: first.nextCursor })).status).toBe(400);
    expect((await send("gm", { ...request, cursor: "invalid" })).status).toBe(400);
  });

  it("continues bounded searches through hidden-only pages without exposing path names", async () => {
    for (let n = 0; n < 120; n++) {
      const id = `hidden-${String(n).padStart(4, "0")}`;
      mocks.rows.set(`users/guest/characters/${id}`, { userId: "guest", adminHidden: true, name: "Lótus" });
    }
    mocks.rows.set("users/guest/characters/z-match", { userId: "guest", name: "Lótus" });
    const request = { action: "piece-catalog", query: "lotus" };
    const first = await (await send("gm", request)).json();
    expect(first.sheets).toEqual([]);
    expect(mocks.pageReads).toHaveBeenCalledTimes(4);
    expect(Buffer.from(first.nextCursor, "base64url").toString()).not.toContain("users/guest/characters");
    const next = await (await send("gm", { ...request, cursor: first.nextCursor })).json();
    expect(next.sheets).toEqual([expect.objectContaining({ characterId: "z-match", label: "Lótus" })]);
    expect(next.nextCursor).toBeUndefined();
  });

  it("lists eligible named site accounts without exposing email or hidden lifecycle details", async () => {
    for (const [id, displayName] of [["active", "Álvaro"], ["locked", "Álvaro"], ["alias", "person@example.test"], ["missing", "Álvaro"]]) {
      mocks.profiles.set(id, { displayName, email: "private@example.test", privateMarker: "secret" });
      if (id !== "missing") mocks.auth.set(id, { uid: id, disabled: id === "locked" });
    }
    const command = { action: "directory", query: "alvaro" };
    const response = await send("gm", command);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ accounts: [{ userId: "active", displayName: "Álvaro", identifier: expect.any(String), member: false }] });
    const all = await (await send("gm", { ...command, query: "" })).json();
    expect(all.accounts.map((entry: { userId: string }) => entry.userId).sort()).toEqual(["active", "alias", "gm", "guest"]);
    expect(JSON.stringify(all)).not.toContain("@");
    expect(await (await send("gm", { ...command, cursor: "bad/path" })).status).toBe(400);
    expect(await (await send("gm", { ...command, cursor: "invalid" })).status).toBe(400);
    expect(await (await send("guest", command)).status).toBe(403);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("uses a cursor to reach additional eligible profiles without repeating previous results", async () => {
    for (let i = 0; i < 18; i++) {
      const id = "a" + String(i).padStart(2, "0");
      mocks.profiles.set(id, { displayName: "Nome repetido" });
      mocks.auth.set(id, { uid: id, disabled: false });
    }
    const request = { action: "directory", query: "nome" };
    const first = await (await send("gm", request)).json();
    const second = await (await send("gm", { ...request, cursor: first.nextCursor })).json();
    expect(first.accounts).toHaveLength(12);
    expect(second.accounts).toHaveLength(6);
    expect(new Set([...first.accounts, ...second.accounts].map((entry) => entry.identifier)).size).toBe(18);
    expect(second.nextCursor).toBeUndefined();
  });

  it("finds a name past the first Auth page on one search submission", async () => {
    for (let i = 0; i < 14; i++) {
      const uid = "a" + String(i).padStart(2, "0");
      mocks.auth.set(uid, { uid, disabled: false, displayName: "Other player" });
    }
    mocks.auth.set("z", { uid: "z", disabled: false, displayName: "Álvaro Teste" });
    const result = await (await send("gm", { action: "directory", query: "alvaro teste" })).json();
    expect(result).toEqual({ accounts: [{ userId: "z", displayName: "Álvaro Teste", identifier: expect.any(String), member: false }] });
  });

  it("preserves continuation when the bounded search finds no match", async () => {
    for (let i = 0; i < 50; i++) {
      const uid = "a" + String(i).padStart(2, "0");
      mocks.auth.set(uid, { uid, disabled: false, displayName: "Other player" });
    }
    mocks.auth.set("z", { uid: "z", disabled: false, displayName: "Somente na última página" });
    const request = { action: "directory", query: "ultima pagina" };
    const first = await (await send("gm", request)).json();
    expect(first).toEqual({ accounts: [], nextCursor: "48" });
    const next = await (await send("gm", { ...request, cursor: first.nextCursor })).json();
    expect(next.accounts.map((entry: { userId: string }) => entry.userId)).toEqual(["z"]);
    expect(next.nextCursor).toBeUndefined();
  });

  it("looks up exact account with minimal output, adds without a sheet, and never changes initiative", async () => {
    const initial = stored();
    const found = await send("gm", { ...lookup, email: " Guest@EXAMPLE.test " });
    expect(found.status).toBe(200);
    expect(found.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await found.json()).toEqual({ account: { userId: "guest", displayName: "Conta de teste", identifier: expect.stringMatching(/^[0-9A-F]{10}$/), member: false } });
    expect(await (await send("gm", sheets)).json()).toEqual({ sheets: [] });
    expect(await (await send("gm", add)).json()).toEqual({ added: true });
    expect(await (await send("gm", add)).json()).toEqual({ added: false });
    expect(stored().participantUserIds).toEqual(["guest"]);
    expect(stored().state).toEqual(initial.state);
    expect(stored().session).toEqual(initial.session);
    expect(stored().version).toBe(initial.version + 1);
    expect(mocks.update).toHaveBeenCalledTimes(1);
    const member = await send("gm", lookup);
    expect((await member.json()).account.member).toBe(true);
    for (const action of [lookup, add, sheets, sheet]) expect((await send("guest", action)).status).toBe(403);
  });

  it("lists and opens only eligible owned sheets before adding an account, without modifying anything", async () => {
    const base = { userId: "guest", identity: { heroName: "Farol Azul", history: "story" }, notes: "not in DTO" };
    mocks.rows.set("users/guest/characters/hero", base);
    mocks.rows.set("users/guest/characters/hidden", { ...base, adminHidden: true });
    mocks.rows.set("users/guest/characters/wrong", { ...base, userId: "other" });
    const listed = await send("gm", sheets);
    expect(listed.status).toBe(200);
    expect((await listed.json()).sheets).toEqual([{ userId: "guest", displayName: "Conta de teste", identifier: expect.any(String), characterId: "hero", label: "Farol Azul" }]);
    const opened = await send("gm", sheet);
    expect(opened.status).toBe(200);
    const result = (await opened.json()).sheet;
    expect(result).toMatchObject({ userId: "guest", characterId: "hero", label: "Farol Azul", powerLevel: 10 });
    expect(result).not.toHaveProperty("notes");
    expect(result).not.toHaveProperty("identity");
    expect(result.attributes.length).toBeGreaterThan(0);
    for (const characterId of ["hidden", "wrong", "missing"]) {
      expect((await send("gm", { ...sheet, characterId })).status).toBe(404);
    }
    expect(stored().participantUserIds).toEqual([]);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("matches Gallery for nested hidden folders, keeps own hidden sheets visible, and checks each fresh read", async () => {
    const base = (userId: string) => ({ userId, identity: { heroName: "Paládio" } });
    for (const owner of ["guest", "gm"]) {
      const root = "users/" + owner;
      mocks.rows.set(root + "/folders/hidden", { adminHidden: true });
      mocks.rows.set(root + "/folders/child", { parentId: "hidden" });
      mocks.rows.set(root + "/folders/grandchild", { parentId: "child" });
      mocks.rows.set(root + "/folders/visible", { parentId: "absent" });
      mocks.rows.set(root + "/characters/hidden-sheet", { ...base(owner), folderId: "hidden" });
      mocks.rows.set(root + "/characters/nested-sheet", { ...base(owner), folderId: "grandchild" });
      mocks.rows.set(root + "/characters/visible-sheet", { ...base(owner), folderId: "visible" });
      mocks.rows.set(root + "/characters/missing-folder", { ...base(owner), folderId: "absent" });
      mocks.rows.set(root + "/characters/directly-hidden", { ...base(owner), adminHidden: true });
    }
    const listed = await send("gm", sheets);
    expect((await listed.json()).sheets.map(({ characterId }: { characterId: string }) => characterId))
      .toEqual(["missing-folder", "visible-sheet"]);
    expect(mocks.read.mock.calls.filter(([path]) => path === "users/guest/folders")).toHaveLength(1);
    for (const characterId of ["hidden-sheet", "nested-sheet", "directly-hidden"]) {
      expect((await send("gm", { ...sheet, characterId })).status).toBe(404);
      expect((await send("gm", { ...sheet, userId: "gm", characterId })).status).toBe(200);
    }
    const owner = await send("gm", { ...sheets, userId: "gm" });
    expect((await owner.json()).sheets).toHaveLength(5);
    expect(mocks.read.mock.calls.filter(([path]) => path === "users/gm/folders")).toHaveLength(0);
    expect((await send("gm", { ...sheet, characterId: "visible-sheet" })).status).toBe(200);
    mocks.rows.set("users/guest/folders/visible", { parentId: "hidden" });
    expect((await send("gm", { ...sheet, characterId: "visible-sheet" })).status).toBe(404);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("rechecks Auth, profile, transition and erasure after a successful lookup", async () => {
    expect((await send("gm", lookup)).status).toBe(200);
    const account = mocks.auth.get("guest")!;
    account.disabled = true;
    for (const action of [add, sheets, sheet]) expect((await send("gm", action)).status).toBe(409);
    account.disabled = false;
    mocks.profiles.set("guest", { disabled: true });
    expect((await send("gm", add)).status).toBe(409);
    mocks.profiles.delete("guest");
    mocks.rows.set("privateAccountPrivilegeMutations/guest", { token: "pending" });
    expect((await send("gm", add)).status).toBe(409);
    mocks.rows.clear();
    mocks.rows.set(tablePath, createEncounterDocument({ title: "GM table", tabletop: true, participants: [] }, "table", "gm") as unknown as Record<string, unknown>);
    const { ACCOUNT_ERASURE_LOCKS_COLLECTION } = await import("@/lib/account-erasure-media");
    mocks.rows.set(ACCOUNT_ERASURE_LOCKS_COLLECTION + "/guest", { active: true });
    expect((await send("gm", sheet)).status).toBe(409);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("rejects unauthorized, invalid, missing and stale-GM actions without returning private metadata", async () => {
    expect((await send(undefined, lookup)).status).toBe(401);
    expect((await send("guest", lookup)).status).toBe(403);
    expect(mocks.lookup).not.toHaveBeenCalled();
    expect((await send("gm", { ...lookup, email: "guest" })).status).toBe(400);
    expect((await send("gm", { ...lookup, email: "missing@example.test" })).status).toBe(404);
    expect((await send("gm", { ...add, userId: "missing" })).status).toBe(404);
    expect((await send("gm", { ...sheet, characterId: "../other" })).status).toBe(400);
    mocks.auth.get("gm")!.customClaims = { admin: false };
    expect((await send("gm", lookup)).status).toBe(403);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("finds by name and adds a live Auth account even before it creates a profile", async () => {
    mocks.profiles.delete("guest");
    mocks.auth.set("guest", { uid: "guest", disabled: false, displayName: "Regina Ávila", email: "guest@example.test" });
    const directory = await (await send("gm", { action: "directory", query: "avila" })).json();
    expect(directory).toEqual({ accounts: [{ userId: "guest", displayName: "Regina Ávila", identifier: expect.any(String), member: false }] });
    expect(await (await send("gm", add)).json()).toEqual({ added: true });
    expect(stored().participantUserIds).toEqual(["guest"]);
  });
});
