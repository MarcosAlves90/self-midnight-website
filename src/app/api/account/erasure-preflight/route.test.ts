import { beforeEach, describe, expect, it, vi } from "vitest";

const firebase = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  getUser: vi.fn(),
  profile: vi.fn(),
  memberships: vi.fn(),
  ownerships: vi.fn(),
  db: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => ({
  getAdminAuth: () => ({
    verifyIdToken: firebase.verifyIdToken,
    getUser: firebase.getUser,
  }),
  getAdminDb: firebase.db,
}));

import { POST } from "./route";

const url = "https://midnight.example/api/account/erasure-preflight";
const request = (token = "session-token", body?: string, search = "") =>
  new Request(url + search, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body,
  });
const makeDoc = (id: string, data: unknown) => ({ id, data: () => data });
const roster = (...people: string[]) =>
  people.map((uid) => ({ userId: uid, role: "administrator" }));

beforeEach(() => {
  vi.resetAllMocks();
  const now = Math.floor(Date.now() / 1000);
  firebase.verifyIdToken.mockResolvedValue({
    uid: "verified-user",
    auth_time: now,
  });
  firebase.getUser.mockResolvedValue({ disabled: false, customClaims: {} });
  firebase.profile.mockResolvedValue({ data: () => ({ isAdmin: false }) });
  firebase.memberships.mockResolvedValue({ docs: [] });
  firebase.ownerships.mockResolvedValue({ docs: [] });
  firebase.db.mockReturnValue({
    collection(name: string) {
      if (name === "users")
        return {
          doc(uid: string) {
            expect(uid).toBe("verified-user");
            return { get: firebase.profile };
          },
        };
      expect(name).toBe("campaigns");
      return {
        where(key: string, verb: string, uid: string) {
          expect(uid).toBe("verified-user");
          expect([key, verb]).toEqual(
            key === "memberUserIds"
              ? ["memberUserIds", "array-contains"]
              : ["ownerUserId", "=="],
          );
          return {
            limit(num: number) {
              expect(num).toBe(50);
              return {
                get:
                  key === "memberUserIds"
                    ? firebase.memberships
                    : firebase.ownerships,
              };
            },
          };
        },
      };
    },
  });
});

describe("account erasure read-only check", () => {
  it("authenticates with revocation checks, binds every query to token UID, and cannot queue deletion", async () => {
    const response = await POST(request());
    expect(firebase.verifyIdToken).toHaveBeenCalledWith("session-token", true);
    expect(firebase.getUser).toHaveBeenCalledWith("verified-user");
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "execution-unavailable",
      requestCreated: false,
    });
  });

  it("rejects supplied UID or a body before contacting either service", async () => {
    expect(
      (await POST(request("token", undefined, "?uid=victim"))).status,
    ).toBe(400);
    expect((await POST(request("token", '{"uid":"victim"}'))).status).toBe(400);
    expect((await POST(request("token", "{}"))).status).toBe(400);
    expect(firebase.verifyIdToken).not.toHaveBeenCalled();
  });

  it("does not use token issue time as recent reauth and fails closed on revoked or future sessions", async () => {
    const now = Math.floor(Date.now() / 1000);
    firebase.verifyIdToken.mockResolvedValueOnce({
      uid: "verified-user",
      auth_time: now - 601,
      iat: now,
    });
    expect(await (await POST(request())).json()).toEqual({
      status: "reauthentication-required",
    });
    firebase.verifyIdToken.mockResolvedValueOnce({
      uid: "verified-user",
      auth_time: now + 100,
    });
    expect((await POST(request())).status).toBe(401);
    firebase.verifyIdToken.mockRejectedValueOnce(Error("raw auth metadata"));
    expect(await (await POST(request())).json()).toEqual({
      status: "unauthenticated",
    });
    expect((await POST(request(""))).status).toBe(401);
    expect(firebase.db).not.toHaveBeenCalled();
  });

  it("blocks effective admin claims even when the issued token did not have them", async () => {
    firebase.getUser.mockResolvedValueOnce({
      disabled: false,
      customClaims: { admin: true },
    });
    expect(await (await POST(request())).json()).toEqual({
      status: "blocked-privileged",
      requestCreated: false,
    });
    expect(firebase.db).not.toHaveBeenCalled();
  });

  it("treats campaigns with one unique GM or a broken owner roster as blocked", async () => {
    firebase.ownerships.mockResolvedValueOnce({
      docs: [
        makeDoc("campaign", {
          ownerUserId: "verified-user",
          members: roster("verified-user", "verified-user"),
        }),
      ],
    });
    expect(await (await POST(request())).json()).toEqual({
      status: "blocked-last-game-master",
      requestCreated: false,
    });
    firebase.ownerships.mockResolvedValueOnce({
      docs: [makeDoc("campaign", { ownerUserId: "verified-user" })],
    });
    expect(await (await POST(request())).json()).toEqual({
      status: "blocked-last-game-master",
      requestCreated: false,
    });
  });

  it("requires transfer for another campaign administrator or owner too", async () => {
    firebase.memberships.mockResolvedValueOnce({
      docs: [
        makeDoc("campaign", {
          ownerUserId: "other",
          members: roster("verified-user", "other"),
        }),
      ],
    });
    expect(await (await POST(request())).json()).toEqual({
      status: "blocked-privileged",
      requestCreated: false,
    });
  });

  it("returns no user/campaign data on infrastructure error", async () => {
    firebase.memberships.mockRejectedValueOnce(Error("secret user data"));
    const result = await POST(request());
    expect(result.status).toBe(503);
    expect(await result.json()).toEqual({ status: "unavailable" });
  });
});
