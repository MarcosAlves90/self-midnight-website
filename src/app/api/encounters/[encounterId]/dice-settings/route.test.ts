import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rows: new Map<string, Record<string, unknown>>(),
  accounts: vi.fn(),
}));
vi.mock("@/lib/tabletop-account-access", async (load) => ({
  ...(await load<typeof import("@/lib/tabletop-account-access")>()),
  assertEligibleTabletopAccount: mocks.accounts,
}));
vi.mock("@/lib/firebaseAdmin", () => {
  type Ref = { path: string };
  const node = (path: string) => ({
    path,
    doc: (id: string) => node(path + "/" + id),
    collection: (id: string) => node(path + "/" + id),
  });
  const get = async (ref: Ref) => ({ data: () => mocks.rows.get(ref.path) });
  return {
    verifyIdToken: async (uid: string) => ({ uid, admin: uid.startsWith("gm") }),
    getAdminDb: () => ({
      collection: node,
      runTransaction: async (fn: (tx: unknown) => Promise<unknown>) => fn({
        get,
        getAll: (...refs: Ref[]) => Promise.all(refs.map(get)),
        set: (ref: Ref, update: Record<string, unknown>) =>
          mocks.rows.set(ref.path, { ...mocks.rows.get(ref.path), ...update }),
      }),
    }),
  };
});

import { GET, PATCH } from "./route";
const table = "encounters/mesa";
const ctx = { params: Promise.resolve({ encounterId: "mesa" }) };
const read = (uid: string, roster = false) => GET(
  new Request("https://test/api/encounters/mesa/dice-settings" + (roster ? "?participants=1" : ""), {
    headers: { Authorization: "Bearer " + uid },
  }), ctx);
const write = (uid: string, body: Record<string, unknown>) => PATCH(
  new Request("https://test/api/encounters/mesa/dice-settings", {
    method: "PATCH", body: JSON.stringify(body), headers: { Authorization: "Bearer " + uid },
  }), ctx);

beforeEach(() => {
  mocks.rows.clear();
  mocks.rows.set(table, { tabletop: true, status: "active", adminId: "gm1", participantUserIds: ["player", "other"] });
  mocks.rows.set("users/player", { displayName: "Jogadora" });
  mocks.accounts.mockReset().mockImplementation(async (_db, _tx, uid: string) => ({ administrator: uid.startsWith("gm") }));
});

describe("tabletop dice settings API", () => {
  it("keeps viewer opt-ins private and never lets table eligibility force opt-in", async () => {
    expect((await write("player", { type: "viewer", enabled: true })).status).toBe(204);
    expect(await (await read("player")).json()).toEqual({ viewerEnabled: true, eligible: true, ownSharing: false, canManage: false });
    expect((await write("gm1", { type: "eligibility", userId: "player", enabled: false })).status).toBe(204);
    expect(await (await read("player")).json()).toMatchObject({ viewerEnabled: true, eligible: false });
    expect(await (await read("other")).json()).toMatchObject({ viewerEnabled: false, eligible: true });
    expect((await write("player", { type: "viewer", enabled: false })).status).toBe(204);
    expect((await write("gm1", { type: "eligibility", userId: "player", enabled: true })).status).toBe(204);
    expect(await (await read("player")).json()).toMatchObject({ viewerEnabled: false, eligible: true });
    expect(await (await read("gm1", true)).json()).toMatchObject({
      participants: [{ userId: "player", displayName: "Jogadora", eligible: true }, { userId: "other", eligible: true }],
    });
    expect((await read("player", true)).status).toBe(404);
  });

  it("keeps sharing opt-in per GM and rejects attempts to set it for someone else", async () => {
    expect((await write("gm1", { type: "own-sharing", enabled: true })).status).toBe(204);
    expect(await (await read("gm1")).json()).toMatchObject({ ownSharing: true });
    expect(await (await read("gm2")).json()).toMatchObject({ ownSharing: false });
    expect((await write("gm1", { type: "own-sharing", userId: "gm2", enabled: true })).status).toBe(400);
    expect((await write("player", { type: "own-sharing", enabled: true })).status).toBe(404);
    expect((await write("player", { type: "eligibility", userId: "other", enabled: false })).status).toBe(404);
    expect((await write("gm2", { type: "eligibility", userId: "outsider", enabled: false })).status).toBe(404);
  });

  it("denies outsiders, stale admin claims and non-owner GMs for hidden tables", async () => {
    expect((await read("outsider")).status).toBe(404);
    mocks.rows.set(table, { ...mocks.rows.get(table), hiddenFromOtherAdmins: true });
    expect((await read("gm1", true)).status).toBe(200);
    expect((await read("gm2")).status).toBe(404);
    expect((await read("player")).status).toBe(200);
    mocks.accounts.mockResolvedValue({ administrator: false });
    expect((await read("gm1")).status).toBe(404);
    expect(mocks.rows.has(table + "/diceSettings/gm2")).toBe(false);
  });

  it("returns private, uncacheable responses and rejects oversized or malformed writes", async () => {
    const result = await read("player");
    expect(result.headers.get("Cache-Control")).toBe("private, no-store");
    expect((await write("player", { type: "viewer", enabled: "true" })).status).toBe(400);
    expect((await write("player", { type: "viewer", enabled: "x".repeat(1024) })).status).toBe(413);
  });
});
