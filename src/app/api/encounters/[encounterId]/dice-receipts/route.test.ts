import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rows: new Map<string, Record<string, unknown>>(),
  receipts: [] as Record<string, unknown>[],
  subject: vi.fn(),
  read: vi.fn(),
  query: vi.fn(),
}));

vi.mock("@/lib/tabletop-account-access", async (load) => ({
  ...(await load<typeof import("@/lib/tabletop-account-access")>()),
  assertEligibleTabletopAccount: vi.fn(async (_db, _tx, uid: string) => ({ administrator: uid.startsWith("gm") })),
  readTabletopOwnedSheet: mocks.subject,
}));

vi.mock("@/lib/firebaseAdmin", () => {
  type Ref = { path: string };
  const node = (path: string): Ref & Record<string, unknown> => ({
    path,
    doc: (id: string) => node(path + "/" + id),
    collection: (id: string) => node(path + "/" + id),
    where: (...where: unknown[]) => { mocks.query(...where); return node(path); },
    orderBy: () => node(path),
    limit: () => node(path),
  });
  const get = async (ref: Ref) => {
    mocks.read(ref.path);
    return { data: () => mocks.rows.get(ref.path), readTime: new Timestamp(100, 50),
      docs: mocks.receipts.map((row) => ({ data: () => row })) };
  };
  return {
    verifyIdToken: async (uid: string) => ({ uid, admin: uid.startsWith("gm") }),
    getAdminDb: () => ({
      collection: node,
      runTransaction: async (fn: (tx: unknown) => Promise<unknown>) => fn({
        get, getAll: (...refs: Ref[]) => Promise.all(refs.map(get)),
      }),
    }),
  };
});

import { TabletopError } from "@/services/repository/tabletop-roster";
import { GET } from "./route";

const table = "encounters/mesa";
const id = (slot: number) => "00000000-0000-0000-0000-" + slot.toString().padStart(12, "0");
const row = (slot: number, overrides: Record<string, unknown> = {}) => ({
  id: id(slot), rollerId: "player", rollerRole: "player", audience: "eligible-table", gmSharingAtRoll: false,
  version: slot + 2, faces: [5, 20], subjectIds: ["known"], ...overrides,
});
const read = (uid: string, after = "99.000000000.2") => GET(
  new Request("https://test/api/encounters/mesa/dice-receipts" + (after ? "?after=" + after : ""), {
    headers: { Authorization: "Bearer " + uid },
  }), { params: Promise.resolve({ encounterId: "mesa" }) });

beforeEach(() => {
  vi.unstubAllEnvs();
  mocks.rows.clear();
  mocks.rows.set(table, {
    tabletop: true, status: "active", version: 10, adminId: "gm1", participantUserIds: ["player", "viewer"],
    state: { participants: {
      known: { kind: "object" },
      hidden: { userId: "gm1", characterId: "private", kind: "character" },
    } },
  });
  for (const uid of ["player", "viewer", "gm1", "gm2", "outsider"])
    mocks.rows.set("privateTabletopDicePreferences/" + uid, { enabled: true, shareOwnRolls: uid === "gm1" });
  mocks.receipts.length = 0;
  mocks.read.mockClear();
  mocks.query.mockClear();
  mocks.subject.mockReset().mockImplementation(async (_db, _tx, owner: string, _sheet: string, viewer: string) => {
    if (owner !== viewer) throw new TabletopError(404, "Not visible");
  });
});

describe("dice receipt delivery", () => {
  it("goes no further than sanitized public faces and hides private, hidden, and unshared rolls entirely", async () => {
    mocks.receipts.push(row(1), row(2, { rollerId: "gm1", rollerRole: "gm", gmSharingAtRoll: true }),
      row(3, { rollerId: "gm1", rollerRole: "gm", audience: "roller-only", gmSharingAtRoll: true, faces: [1] }),
      row(4, { rollerId: "gm2", rollerRole: "gm", gmSharingAtRoll: false, faces: [2] }),
      row(5, { rollerId: "gm1", rollerRole: "gm", gmSharingAtRoll: true, faces: [3], subjectIds: ["hidden"] }),
      row(6, { rollerId: "former-player", faces: [4] }));
    const result = await read("viewer");
    expect(result.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await result.json()).toEqual({ after: "100.000000050.2", eligible: true,
      receipts: [{ id: id(1), faces: [5, 20] }, { id: id(2), faces: [5, 20] }] });
    expect(await (await read("gm1")).json()).toMatchObject({ receipts: [
      { id: id(1), faces: [5, 20] }, { id: id(2), faces: [5, 20] }, { id: id(3), faces: [1] }, { id: id(5), faces: [3] },
    ] });
    mocks.rows.set("privateTabletopDicePreferences/gm1", { enabled: true, shareOwnRolls: false });
    expect(await (await read("viewer")).json()).toMatchObject({ receipts: [{ id: id(1), faces: [5, 20] }] });
  });

  it("ignores publications for actions at or before the connection version", async () => {
    mocks.receipts.push(row(1, { version: 1 }), row(2, { version: 2 }),
      row(3, { version: 3 }), row(4, { version: 11 }));
    expect(await (await read("viewer")).json()).toEqual({
      after: "100.000000050.2", eligible: true, receipts: [{ id: id(3), faces: [5, 20] }],
    });
  });

  it("queries no receipt when starting, reconnecting stale, disallowed, or not opted in", async () => {
    mocks.receipts.push(row(1));
    expect(await (await read("viewer", "")).json()).toMatchObject({ eligible: true, receipts: [] });
    expect(await (await read("viewer", "90.000000000.2")).json()).toMatchObject({ eligible: true, receipts: [] });
    expect((await read("outsider")).status).toBe(404);
    mocks.rows.set(table + "/diceSettings/viewer", { eligible: false });
    expect(await (await read("viewer")).json()).toMatchObject({ eligible: false, receipts: [] });
    mocks.rows.delete(table + "/diceSettings/viewer");
    mocks.rows.set("privateTabletopDicePreferences/viewer", { enabled: false });
    expect(await (await read("viewer")).json()).toMatchObject({ eligible: false, receipts: [] });
    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.read.mock.calls.some(([path]) => path.endsWith("/diceReceipts"))).toBe(false);
  });
});
