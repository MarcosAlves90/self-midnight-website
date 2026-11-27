import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NarrativeDecision } from "@/modules/character-approval/domain/narrative-review";
import { GET, POST } from "./route";

const fixture = vi.hoisted(() => ({
  uid: "",
  admin: false,
  seconds: 10,
  linked: true,
  history: [] as NarrativeDecision[],
}));

vi.mock("@/lib/firebaseAdmin", () => ({
  verifyIdToken: vi.fn(async () => ({
    uid: fixture.uid,
    admin: fixture.admin,
  })),
  getAdminDb: () => {
    const ref = (path: string): unknown => ({
      collection: (name: string) => ref(path + "/" + name),
      doc: (id: string) => ref(path + "/" + id),
      orderBy: (field: string, order: string) => {
        expect([field, order]).toEqual(["sequence", "desc"]);
        return ref(path);
      },
      path,
    });
    return {
      collection: (name: string) => ref(name),
      runTransaction: (callback: (tx: unknown) => Promise<unknown>) =>
        callback({
          get: async ({ path }: { path: string }) => {
            if (path === "campaigns/camp")
              return {
                exists: true,
                data: () => ({
                  members: [
                    { userId: "gm", role: "administrator" },
                    {
                      userId: "owner",
                      role: "administrator",
                      characterIds: fixture.linked ? ["hero"] : [],
                    },
                    { userId: "member", role: "member" },
                  ],
                }),
              };
            if (path === "users/owner/characters/hero")
              return {
                updateTime: { seconds: fixture.seconds, nanoseconds: 42 },
                data: () => ({
                  userId: "owner",
                  identity: { heroName: "Heroína", complications: [] },
                }),
              };
            if (/^narrativeReviews\/[a-f0-9]{64}$/.test(path)) {
              return { data: () => fixture.history[0] };
            }
            expect(path).toMatch(/^narrativeReviews\/[a-f0-9]{64}\/history$/);
            return {
              docs: fixture.history.map((event) => ({ data: () => event })),
            };
          },
          set: ({ path }: { path: string }, head: { sequence: number }) => {
            expect(path).toMatch(/^narrativeReviews\/[a-f0-9]{64}$/);
            expect(head.sequence).toBe((fixture.history[0]?.sequence ?? 0) + 1);
          },
          create: ({ path }: { path: string }, decision: NarrativeDecision) => {
            expect(path).toMatch(
              new RegExp("/history/" + decision.sequence + "$"),
            );
            fixture.history.unshift(decision);
          },
        }),
    };
  },
}));

const url =
  "https://test.local/api/campaigns/camp/narrative-reviews?userId=owner&characterId=hero";
const context = { params: Promise.resolve({ campaignId: "camp" }) };
const command = {
  kind: "approved",
  comment: "  Coerente com a campanha  ",
  revision: "10:42",
  sequence: 0,
};

function read(uid: string | null) {
  fixture.uid = uid ?? "";
  return GET(
    new Request(url, { headers: uid ? { Authorization: "Bearer token" } : {} }),
    context,
  );
}

function write(uid: string, fields: Record<string, unknown> = {}) {
  fixture.uid = uid;
  return POST(
    new Request(url, {
      method: "POST",
      headers: {
        Authorization: "Bearer token",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...command, ...fields }),
    }),
    context,
  );
}

beforeEach(() => {
  fixture.history = [];
  fixture.seconds = 10;
  fixture.admin = false;
  fixture.linked = true;
});

describe("campaign narrative review", () => {
  it("prevents unsigned, unrelated, peer and self-approval access even with a platform admin claim", async () => {
    expect((await read(null)).status).toBe(401);
    fixture.admin = true;
    expect((await read("outsider")).status).toBe(403);
    expect((await read("member")).status).toBe(403);
    expect((await write("owner")).status).toBe(403);
    expect((await write("member")).status).toBe(403);
    expect((await write("gm", { actorId: "forged" })).status).toBe(400);
    expect((await write("gm", { comment: " " })).status).toBe(400);
    expect(fixture.history).toHaveLength(0);
    expect((await read("owner")).status).toBe(200);
    fixture.linked = false;
    expect((await read("gm")).status).toBe(404);
  });

  it("records all decisions with meaningful comments and server actor, independently of mechanics", async () => {
    expect(await (await read("owner")).json()).toMatchObject({
      status: "unreviewed",
      complications: [],
    });
    expect((await write("gm", { kind: "revoked" })).status).toBe(409);
    expect(await (await write("gm")).json()).toMatchObject({
      status: "approved",
      history: [
        { actorId: "gm", comment: "Coerente com a campanha", sequence: 1 },
      ],
    });
    expect((await write("gm")).status).toBe(409);
    expect(
      await (await write("gm", { kind: "revoked", sequence: 1 })).json(),
    ).toMatchObject({ status: "revoked" });
    expect(
      await (
        await write("gm", { kind: "changes-requested", sequence: 2 })
      ).json(),
    ).toMatchObject({ status: "changes-requested" });
    expect(await (await read("owner")).json()).toMatchObject({
      status: "changes-requested",
      history: [
        { kind: "changes-requested" },
        { kind: "revoked" },
        { kind: "approved" },
      ],
    });
  });

  it("flags a persisted sheet edit and rejects a decision on the previous revision", async () => {
    expect((await write("gm")).status).toBe(200);
    fixture.seconds++;
    expect(await (await read("owner")).json()).toMatchObject({
      status: "needs-review",
      revision: "11:42",
      history: [{ revision: "10:42" }],
    });
    expect((await write("gm", { sequence: 1 })).status).toBe(409);
    expect(
      await (await write("gm", { sequence: 1, revision: "11:42" })).json(),
    ).toMatchObject({
      status: "approved",
      history: [{ revision: "11:42" }, { revision: "10:42" }],
    });
  });
});
