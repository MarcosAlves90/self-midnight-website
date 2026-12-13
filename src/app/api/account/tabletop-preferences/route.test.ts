import { beforeEach, expect, it, vi } from "vitest";
import { TabletopError } from "@/services/repository/tabletop-roster";
import { GET, PATCH } from "./route";

const backend = vi.hoisted(() => ({ auth: vi.fn(), db: vi.fn(), eligible: vi.fn() }));
vi.mock("@/lib/firebaseAdmin", () => ({ getAdminAuth: backend.auth, getAdminDb: backend.db }));
vi.mock("@/lib/tabletop-account-access", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/tabletop-account-access")>(),
  assertEligibleTabletopAccount: backend.eligible,
}));

const decision = (showObjectActionButtons: boolean) => ({ showObjectActionButtons });
const stored = new Map<string, object>();
const verify = vi.fn(async (token: string) => ({
  ...(token === "a" ? { uid: "user-a", admin: true } : token === "b" ? { uid: "user-b" } : {}),
}));
const tx = {
  get: vi.fn(async (ref: string) => ({ data: () => stored.get(ref) })),
  set: vi.fn((ref: string, patch: object) => { stored.set(ref, { ...stored.get(ref), ...patch }); }),
};
const db = {
  collection: (collection: string) => ({ doc: (id: string) => collection + "/" + id }),
  runTransaction: vi.fn(async (fn: (transaction: typeof tx) => Promise<unknown>) => fn(tx)),
};
function request(token = "a", body?: unknown, query = "") {
  return new Request("http://localhost/api/account/tabletop-preferences" + query, {
    method: body === undefined ? "GET" : "PATCH",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
beforeEach(() => {
  vi.clearAllMocks();
  stored.clear();
  backend.auth.mockReturnValue({ verifyIdToken: verify });
  backend.db.mockReturnValue(db);
  backend.eligible.mockReset().mockResolvedValue(undefined);
});

it("uses only the authenticated account, persists a strict boolean, and reveals no other settings", async () => {
  const first = await GET(request());
  expect(first.headers.get("Cache-Control")).toBe("private, no-store");
  expect(await first.json()).toEqual(decision(false));
  stored.set("privateTabletopPreferences/user-a", { unrelated: "keep and never return" });
  const patch = await PATCH(request("a", decision(true)));
  expect(patch.status).toBe(200);
  expect(await patch.json()).toEqual(decision(true));
  expect(verify).toHaveBeenLastCalledWith("a", true);
  expect(tx.set).toHaveBeenLastCalledWith("privateTabletopPreferences/user-a", decision(true), { merge: true });
  expect(await (await GET(request())).json()).toEqual(decision(true));
  expect(await (await GET(request("b"))).json()).toEqual(decision(false));
  expect(await (await PATCH(request("b", decision(false)))).json()).toEqual(decision(false));
  expect(await (await GET(request())).json()).toEqual(decision(true));
  expect(backend.eligible).toHaveBeenCalledWith(db, tx, "user-a", true);
  expect(backend.eligible).toHaveBeenCalledWith(db, tx, "user-b", true);
});

it("rejects caller-selected accounts, table ids, malformed and oversized input before accessing Firestore", async () => {
  expect((await GET(request("a", undefined, "?uid=user-b"))).status).toBe(400);
  for (const body of [null, {}, { showObjectActionButtons: "true" }, { ...decision(true), uid: "user-b" },
    { ...decision(true), tableId: "other-table" }, { ...decision(true), extra: "x".repeat(300) }])
    expect((await PATCH(request("a", body))).status).toBe(400);
  expect((await GET(request("not-authenticated"))).status).toBe(401);
  expect(backend.db).not.toHaveBeenCalled();
});

it("does not read or write prefs for a frozen account and returns a safe database error", async () => {
  backend.eligible.mockRejectedValueOnce(new TabletopError(409, "private detail"));
  const frozen = await PATCH(request("a", decision(true)));
  expect(frozen.status).toBe(409);
  expect(await frozen.json()).not.toEqual({ message: "private detail" });
  expect(tx.set).not.toHaveBeenCalled();
  backend.db.mockImplementationOnce(() => { throw Error("private database detail"); });
  const failure = await GET(request("a"));
  expect(failure.status).toBe(503);
  expect(await failure.json()).not.toEqual({ message: "private database detail" });
});
