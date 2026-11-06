import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAdminDb: vi.fn(),
  verifyIdToken: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => mocks);
import { POST } from "./route";

function fixture(uid = "gm") {
  const documents = new Map<string, Record<string, unknown>>([
    [
      "campaigns/c1",
      {
        name: "Campanha",
        ownerUserId: "gm",
        members: [
          { userId: "gm", role: "administrator", characterIds: ["gm-char"] },
          {
            userId: "player",
            role: "member",
            characterIds: ["hero-1", "hero-2"],
          },
        ],
        invitations: [],
        vehicleAssetIds: [],
        version: 1,
        createdAt: new Date("2026-01-01"),
        updatedAt: new Date("2026-01-01"),
      },
    ],
    [
      "users/player/characters/hero-1",
      {
        userId: "player",
        version: 2,
        awardedPowerPoints: 1,
        status: { powerLevel: 10, extraPoints: 1 },
      },
    ],
    [
      "users/player/characters/hero-2",
      {
        userId: "player",
        version: 1,
        awardedPowerPoints: 0,
        status: { powerLevel: 8, extraPoints: 0 },
      },
    ],
  ]);
  const writes: Array<() => void> = [];
  const snapshot = (path: string, id: string) => ({
    id,
    exists: documents.has(path),
    data: () => documents.get(path),
  });
  const collection = (path: string): any => ({
    doc: (id: string) => {
      const documentPath = `${path}/${id}`;
      return {
        id,
        path: documentPath,
        collection: (name: string) => collection(documentPath + "/" + name),
        get: async () => snapshot(documentPath, id),
      };
    },
  });
  const transaction = {
    get: vi.fn(async (ref: { path: string; id: string }) =>
      snapshot(ref.path, ref.id),
    ),
    create: vi.fn((ref: { path: string }, value: Record<string, unknown>) => {
      writes.push(() => {
        documents.set(ref.path, structuredClone(value));
      });
    }),
    set: vi.fn((ref: { path: string }, value: Record<string, unknown>) => {
      writes.push(() => {
        documents.set(ref.path, structuredClone(value));
      });
    }),
    update: vi.fn((ref: { path: string }, value: Record<string, unknown>) => {
      writes.push(() => {
        documents.set(ref.path, {
          ...documents.get(ref.path),
          ...structuredClone(value),
        });
      });
    }),
  };
  const runTransaction = vi.fn(
    async (callback: (tx: typeof transaction) => Promise<unknown>) => {
      writes.length = 0;
      const result = await callback(transaction);
      writes.forEach((write) => write());
      return result;
    },
  );
  mocks.getAdminDb.mockReturnValue({ collection, runTransaction });
  mocks.verifyIdToken.mockResolvedValue({ uid, admin: false });
  return { documents, runTransaction, transaction };
}

function request(body: unknown, token: string | null = "token") {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return new Request("http://localhost/api/campaigns/c1/power-point-grants", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}
const context = { params: Promise.resolve({ campaignId: "c1" }) };
const input = {
  idempotencyKey: "grant-1",
  amount: 3,
  source: "Fim da aventura",
  reason: "A equipe impediu a ameaça.",
  recipients: [
    { userId: "player", characterId: "hero-1" },
    { userId: "player", characterId: "hero-2" },
  ],
};

beforeEach(() => {
  mocks.getAdminDb.mockReset();
  mocks.verifyIdToken.mockReset();
});

describe("campaign Power Point grant API", () => {
  it("credits every linked character once and atomically records the GM's provenance", async () => {
    const f = fixture();
    const first = await POST(request(input), context);
    const body = await first.json();
    const retry = await POST(request(input), context);
    const retryBody = await retry.json();

    expect(first.status).toBe(201);
    expect(f.documents.get("users/player/characters/hero-1")?.status).toEqual({
      powerLevel: 10,
      extraPoints: 1,
    });
    expect(f.documents.get("users/player/characters/hero-2")?.status).toEqual({
      powerLevel: 8,
      extraPoints: 0,
    });
    expect(
      f.documents.get("users/player/characters/hero-1")?.awardedPowerPoints,
    ).toBe(4);
    expect(
      f.documents.get("users/player/characters/hero-2")?.awardedPowerPoints,
    ).toBe(3);
    expect(body.grant).toMatchObject({
      id: "grant-1",
      amount: 3,
      source: input.source,
      reason: input.reason,
      createdBy: "gm",
    });
    expect(body.grant.recipients).toEqual([
      expect.objectContaining({
        characterId: "hero-1",
        balanceBefore: 1,
        balanceAfter: 4,
      }),
      expect.objectContaining({
        characterId: "hero-2",
        balanceBefore: 0,
        balanceAfter: 3,
      }),
    ]);
    expect(retry.status).toBe(200);
    expect(retryBody.duplicate).toBe(true);
    const conflictingRetry = await POST(
      request({ ...input, amount: 5 }),
      context,
    );
    expect(conflictingRetry.status).toBe(409);
    expect(
      f.documents.get("users/player/characters/hero-1")?.awardedPowerPoints,
    ).toBe(4);
    expect(f.runTransaction).toHaveBeenCalledTimes(3);
    expect(
      f.documents.get("campaigns/c1/powerPointGrants/grant-1"),
    ).toBeTruthy();
  });

  it("rejects non-administrators and malformed or unlinked recipients without writes", async () => {
    const denied = fixture("player");
    const deniedResponse = await POST(request(input), context);
    expect(deniedResponse.status).toBe(403);
    expect(denied.transaction.update).not.toHaveBeenCalled();
    expect(denied.transaction.create).not.toHaveBeenCalled();

    const f = fixture();
    for (const invalid of [
      { ...input, amount: 0 },
      { ...input, amount: -1 },
      { ...input, amount: 1.5 },
      { ...input, source: "" },
      { ...input, reason: "" },
      { ...input, recipients: [{ userId: "player", characterId: "unknown" }] },
      { ...input, recipients: [input.recipients[0], input.recipients[0]] },
    ]) {
      const response = await POST(
        request({ ...invalid, idempotencyKey: `bad-${Math.random()}` }),
        context,
      );
      expect(response.status).toBe(400);
    }
    expect(f.transaction.update).not.toHaveBeenCalled();
    expect(f.transaction.create).not.toHaveBeenCalled();
  });

  it("requires authentication before accessing the campaign", async () => {
    const f = fixture();
    const response = await POST(request(input, null), context);
    expect(response.status).toBe(401);
    expect(f.runTransaction).not.toHaveBeenCalled();
  });

  it("returns bad request for malformed JSON without accessing the database", async () => {
    const f = fixture();
    const malformed = new Request("http://localhost", {
      method: "POST",
      headers: new Headers({
        Authorization: "Bearer token",
        "Content-Type": "application/json",
      }),
      body: "{",
    });
    const response = await POST(malformed, context);
    expect(response.status).toBe(400);
    expect(f.runTransaction).not.toHaveBeenCalled();
  });

  it("returns a server error when the grant transaction fails", async () => {
    const f = fixture();
    f.runTransaction.mockRejectedValueOnce(new Error("database unavailable"));

    const response = await POST(request(input), context);

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      message: "Não foi possível conceder Power Points.",
    });
  });
});
