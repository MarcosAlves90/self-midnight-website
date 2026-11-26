import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  data: {} as Record<string, unknown>,
  tokenToUser: vi.fn(),
  write: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => ({
  verifyIdToken: mock.tokenToUser,
  getAdminDb: () => ({
    collection: () => ({ doc: () => "encounterRef" }),
    runTransaction: (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        get: async () => ({ exists: true, data: () => mock.data }),
        update: mock.write,
      }),
  }),
}));
vi.mock("@/lib/mappers/character-mapper", () => ({
  mapFirestoreToCharacter: vi.fn(),
}));

import { POST } from "./route";

const context = { params: Promise.resolve({ encounterId: "arena" }) };
const input = {
  id: "attempt-1",
  counter: { participantId: "hero", powerId: "water", effectId: "dano" },
  source: { participantId: "enemy", powerId: "fire", effectId: "aflicao" },
  subjectId: "hero",
};
const post = (token: string | null, body: unknown) =>
  POST(
    new Request("https://midnight.invalid/api/encounters/arena/countering", {
      method: "POST",
      ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
      body: JSON.stringify(body),
    }),
    context,
  );

describe("Countering HTTP authority", () => {
  beforeEach(() => {
    mock.tokenToUser.mockImplementation(async (token: string) => ({
      uid: token,
    }));
    mock.write.mockReset();
    mock.data = {
      adminId: "gm",
      participantUserIds: ["player", "enemy-owner"],
      state: {
        participants: {
          hero: { id: "hero", userId: "player", characterId: "hero-sheet" },
        },
      },
      status: "active",
      session: { participants: {} },
      version: 1,
    };
  });
  it("requires authentication and forbids client-provided outcomes and rolls", async () => {
    expect((await post(null, { action: "approve", id: input.id })).status).toBe(
      401,
    );
    expect(
      (await post("gm", { action: "approve", id: input.id, rolls: [20, 1] }))
        .status,
    ).toBe(400);
    expect(
      (
        await post("player", {
          action: "propose",
          input: { ...input, result: "countered" },
        })
      ).status,
    ).toBe(400);
    expect(mock.write).not.toHaveBeenCalled();
  });
  it("only accepts the sheet owner as proposer and the encounter GM as adjudicator", async () => {
    expect(
      (await post("enemy-owner", { action: "propose", input })).status,
    ).toBe(403);
    expect(
      (await post("player", { action: "approve", id: input.id })).status,
    ).toBe(403);
    expect(
      (await post("outsider", { action: "approve", id: input.id })).status,
    ).toBe(403);
    expect(mock.write).not.toHaveBeenCalled();
  });
  it("returns the persisted outcome when an already resolved decision is retried", async () => {
    const persisted = {
      ...input,
      submittedBy: "player",
      status: "resolved",
      result: {
        outcome: "countered",
        firstD20: 20,
        secondD20: 9,
        firstTotal: 25,
        secondTotal: 14,
      },
    };
    mock.data.session = { participants: {}, counteringRecords: [persisted] };
    const response = await post("gm", { action: "approve", id: input.id });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ record: persisted });
    const repeatedProposal = await post("player", { action: "propose", input });
    expect(repeatedProposal.status).toBe(200);
    expect(await repeatedProposal.json()).toEqual({ record: persisted });
    expect(mock.write).not.toHaveBeenCalled();
  });
});
