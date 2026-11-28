import { beforeEach, describe, expect, it, vi } from "vitest";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { POST as recoverDamage } from "../recover-damage/route";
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
type Reference = { id: string; collection?: string };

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
      exists: ref.collection !== "privateAccountErasureLocks",
      data: () =>
        ref.collection === "privateAccountErasureLocks" ? undefined : snapshot,
    })),
    update,
  };
  runTransaction = vi.fn(
    async (callback: (tx: typeof transaction) => Promise<unknown>) =>
      callback(transaction),
  );
  mock.getAdminDb.mockReturnValue({
    collection: (name: string) => ({
      doc: (id: string) =>
        name === "privateAccountErasureLocks"
          ? { id, collection: name }
          : { id },
    }),
    runTransaction,
  });
  mock.verifyIdToken.mockImplementation(async (uid: string) => ({ uid }));
});

describe("Hero Point adjudication endpoint", () => {
  it("retains approved and pending requests after natural recovery, reload, and replay", async () => {
    const state = applyEncounterEvent(createEncounterState("scene"), {
      type: "add-participant",
      participant: {
        id: "hero",
        userId: "player",
        characterId: "character-1",
        label: "Hero",
        initiative: 20,
      },
    }).state;
    snapshot = {
      ...snapshot,
      state: applyEncounterEvent(state, { type: "start-encounter" }).state,
      createdAt: "2026-11-26T00:00:00.000Z",
      updatedAt: "2026-11-26T00:00:00.000Z",
      session: applySessionEvent(
        snapshot.session as ReturnType<typeof createSessionState>,
        {
          type: "apply-temporary-modifier",
          modifier: {
            id: "damage-1",
            participantId: "hero",
            label: "Damage penalty",
            value: -1,
            appliesTo: ["salvamento"],
            source: "damage-resistance",
          },
        },
      ).state,
    };
    mock.verifyIdToken.mockImplementation(async (uid: string) => ({
      uid,
      admin: uid === "gm",
    }));
    expect((await call("player", proposal)).status).toBe(200);
    const pending = {
      ...proposal,
      id: "request-2",
      description: "What is past the hatch?",
    };
    expect((await call("player", pending)).status).toBe(200);
    expect((await call("gm", approval)).status).toBe(200);
    const records = (snapshot.session as ReturnType<typeof createSessionState>)
      .heroPointAdjudications;
    expect(records).toHaveLength(2);
    expect(records?.[0].decision?.approved).toBe(true);
    expect(records?.[1].decision).toBeUndefined();
    const recover = () =>
      recoverDamage(
        new Request(
          "https://example.test/api/encounters/scene/recover-damage",
          {
            method: "POST",
            headers: { Authorization: "Bearer gm" },
            body: JSON.stringify({
              targetId: "hero",
              idempotencyKey: "natural-1",
            }),
          },
        ),
        context(),
      );
    const response = await recover();
    expect(response.status).toBe(200);
    snapshot = JSON.parse(JSON.stringify(snapshot)) as Document;
    expect(snapshot.session).toMatchObject({
      participants: { hero: { heroPoints: 0, temporaryModifiers: [] } },
      heroPointAdjudications: records,
    });
    update.mockClear();
    expect((await recover()).status).toBe(200);
    expect((await call("gm", approval)).status).toBe(200);
    expect((await call("player", pending)).status).toBe(200);
    expect(update).not.toHaveBeenCalled();
  });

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
