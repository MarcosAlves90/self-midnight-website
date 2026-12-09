import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEncounterDocument } from "@/services/repository/encounter-repo";

const state = vi.hoisted(() => ({
  getUserByEmail: vi.fn(),
  get: vi.fn(),
  update: vi.fn(),
  userGet: vi.fn(),
  getAll: vi.fn(),
}));

vi.mock("@/lib/firebaseAdmin", () => ({
  verifyIdToken: vi.fn(async (token: string) => ({ uid: token === "former-host" ? "host" : token, admin: token === "host" || token === "second-admin" })),
  getAdminAuth: () => ({ getUserByEmail: state.getUserByEmail }),
  getAdminDb: () => ({
    getAll: state.getAll,
    collection: (name: string) => ({
      doc: (id: string) => ({ id, get: name === "users" ? state.userGet : state.get }),
    }),
    runTransaction: (fn: (tx: unknown) => unknown) => fn({
      get: (ref: { get: () => unknown }) => ref.get(),
      update: state.update,
    }),
  }),
}));
vi.mock("@/lib/account-erasure-write-guard", () => ({
  assertAccountNotUnderErasure: vi.fn(),
  assertAccountsNotUnderErasure: vi.fn(),
}));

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
    document = createEncounterDocument({ title: "Table", tabletop: true, participants: [] }, "table", "host");
    state.get.mockImplementation(async () => ({ id: "table", exists: true, data: () => document }));
    state.update.mockImplementation((_ref, patch) => { document = { ...document, ...patch }; });
    state.userGet.mockResolvedValue({ exists: true, data: () => ({ disabled: false }) });
    state.getAll.mockResolvedValue([{ id: "stable-guest", data: () => ({ displayName: "Guest", email: "changed@example.test" }) }]);
  });

  it("revokes by the stored UID even after the invited email stops resolving", async () => {
    state.getUserByEmail.mockResolvedValueOnce({ uid: "stable-guest", disabled: false, emailVerified: true });
    const invited = await POST(request("host", { type: "invite", email: "before@example.test" }), context);
    expect(invited.status).toBe(200);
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
});
