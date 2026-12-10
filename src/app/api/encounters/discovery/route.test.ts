import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  verifyRequest: vi.fn(),
  getAdminDb: vi.fn(),
  assertEligibleTabletopAccount: vi.fn(),
  discoverTableIds: vi.fn(),
}));

vi.mock("@/lib/firebaseAdmin", () => ({ getAdminDb: mocks.getAdminDb }));
vi.mock("@/lib/tabletop-account-access", () => ({
  assertEligibleTabletopAccount: mocks.assertEligibleTabletopAccount,
}));
vi.mock("../[encounterId]/encounter-route-support", () => ({ verifyRequest: mocks.verifyRequest }));
vi.mock("../table-discovery", () => ({ discoverTableIds: mocks.discoverTableIds }));

import { TabletopError } from "@/services/repository/tabletop-roster";
import { GET } from "./route";

const request = new Request("http://localhost/api/encounters/discovery");
const tx = {};
const db = {
  runTransaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<string[]>) => callback(tx)),
};

describe("authenticated table discovery route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.verifyRequest.mockResolvedValue({ uid: "visitor", isAdministrator: true });
    mocks.getAdminDb.mockReturnValue(db);
    mocks.assertEligibleTabletopAccount.mockResolvedValue({ userId: "visitor", administrator: false });
    mocks.discoverTableIds.mockResolvedValue(["valid"]);
  });

  it("uses the current eligible account and returns only discovery IDs without caching", async () => {
    const response = await GET(request);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(db.runTransaction).toHaveBeenCalledWith(expect.any(Function), { readOnly: true });
    expect(mocks.assertEligibleTabletopAccount).toHaveBeenCalledWith(db, tx, "visitor", true);
    expect(mocks.discoverTableIds).toHaveBeenCalledWith(db, tx, {
      uid: "visitor", isAdministrator: false, isEligible: true,
    });
    expect(await response.json()).toEqual({ tableIds: ["valid"] });
  });

  it("does not query discovery without an authenticated identity", async () => {
    mocks.verifyRequest.mockResolvedValueOnce(null);
    expect((await GET(request)).status).toBe(401);
    expect(mocks.discoverTableIds).not.toHaveBeenCalled();
  });

  it("does not query discovery for an ineligible account", async () => {
    mocks.assertEligibleTabletopAccount.mockRejectedValueOnce(new TabletopError(409, "private account details"));
    const response = await GET(request);
    expect(response.status).toBe(403);
    expect(await response.json()).not.toHaveProperty("tableIds");
    expect(mocks.discoverTableIds).not.toHaveBeenCalled();
  });
});