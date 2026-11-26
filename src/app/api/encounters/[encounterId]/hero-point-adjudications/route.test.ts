import { beforeEach, describe, expect, it, vi } from "vitest";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { POST } from "./route";

const mock = vi.hoisted(() => ({
  getAdminDb: vi.fn(),
  verifyIdToken: vi.fn(),
  mapFirestoreToCharacter: vi.fn(),
}));

vi.mock("@/lib/firebaseAdmin", () => ({
  getAdminDb: mock.getAdminDb,
  verifyIdToken: mock.verifyIdToken,
}));
vi.mock("@/lib/mappers/character-mapper", () => ({
  mapFirestoreToCharacter: mock.mapFirestoreToCharacter,
}));

type Document = Record<string, unknown>;
type Reference = { id: string };

let snapshot: Document;
let update: ReturnType<typeof vi.fn>;
let runTransaction: ReturnType<typeof vi.fn>;

const context = () => ({ params: Promise.resolve({ encounterId: "scene" }) });
function call(token: string | null, body: Document) {
  return POST(
    new Request(
      "https://example.test/api/encounters/scene/hero-point-adjudications",
      {
        method: "POST",
        headers: token === null ? {} : { Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      },
    ),
    context(),
  );
}

const proposal = {
  action: "request",
  id: "request-1",
  use: "inspiration",
  description: "How can we escape?",
  participantId: "hero",
};
const approval = {
  action: "decide",
  id: "request-1",
  approved: true,
  confirmed: true,
  outcome: "A hidden service hatch leads out.",
};

beforeEach(() => {
  vi.resetAllMocks();
  const base = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero",
    kind: "character",
  }).state;
  snapshot = {
    adminId: "gm",
    participantUserIds: ["player", "second-player"],
    status: "active",
    version: 3,
    state: {
      started: true,
      round: 1,
      activeParticipantId: "hero",
      participants: {
        hero: {
          id: "hero",
          userId: "player",
          characterId: "character-1",
          label: "Hero",
        },
      },
    },
    session: base,
  };
  update = vi.fn((_reference: Reference, patch: Document) => {
    snapshot = { ...snapshot, ...patch };
  });
  const transaction = {
    get: vi.fn(async (ref: Reference) => ({
      id: ref.id,
      exists: true,
      data: () => snapshot,
    })),
    update,
  };
  runTransaction = vi.fn(
    async (callback: (tx: typeof transaction) => Promise<unknown>) =>
      callback(transaction),
  );
  mock.getAdminDb.mockReturnValue({
    collection: () => ({ doc: (id: string) => ({ id }) }),
    runTransaction,
  });
  mock.verifyIdToken.mockImplementation(async (uid: string) => ({ uid }));
});

describe("Hero Point adjudication endpoint", () => {
  it("requires authentication and never lets a second player or GM request for someone else's hero", async () => {
    expect((await call(null, proposal)).status).toBe(401);
    expect(mock.getAdminDb).not.toHaveBeenCalled();
    expect((await call("outsider", proposal)).status).toBe(403);
    expect((await call("second-player", proposal)).status).toBe(403);
    expect((await call("gm", proposal)).status).toBe(403);
    expect(update).not.toHaveBeenCalled();
  });

  it("only allows the encounter GM to decide and atomically records the aid with the point debit", async () => {
    expect((await call("player", proposal)).status).toBe(200);
    expect(snapshot.session).toMatchObject({
      participants: { hero: { heroPoints: 1 } },
      heroPointAdjudications: [{ requestedBy: "player", use: "inspiration" }],
    });
    expect((await call("player", approval)).status).toBe(403);
    expect((await call("gm", { ...approval, confirmed: false })).status).toBe(
      409,
    );
    expect(update).toHaveBeenCalledTimes(1);
    expect((await call("gm", approval)).status).toBe(200);
    expect(update).toHaveBeenLastCalledWith(
      { id: "scene" },
      expect.objectContaining({
        version: 5,
        session: expect.objectContaining({
          participants: { hero: expect.objectContaining({ heroPoints: 0 }) },
          heroPointAdjudications: [
            expect.objectContaining({
              decision: expect.objectContaining({
                approved: true,
                outcome: approval.outcome,
                decidedBy: "gm",
              }),
            }),
          ],
        }),
      }),
    );
    expect((await call("gm", approval)).status).toBe(200);
    expect(update).toHaveBeenCalledTimes(2);
  });
});
