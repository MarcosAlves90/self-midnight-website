import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { INITIAL_ATTRIBUTES } from "@/lib/character/attributes";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { POST } from "./route";

const mocked = vi.hoisted(() => ({
  getAdminDb: vi.fn(),
  verifyIdToken: vi.fn(),
  mapFirestoreToCharacter: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => mocked);
vi.mock("@/lib/mappers/character-mapper", () => mocked);

let stored: Record<string, unknown>;
let simulateRetry = false;
const update = vi.fn((_reference: unknown, patch: object) => {
  stored = { ...stored, ...patch };
});
const requestBody = {
  expectedVersion: 4,
  actorId: "actor",
  targetId: "target",
  method: "intimidation",
  interaction: "understands",
  leverage: 0,
};
const params = { params: Promise.resolve({ encounterId: "test" }) };
function send(body: object, token = "gm") {
  return POST(
    new Request("http://localhost/api/encounters/test/demoralize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    }),
    params,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  simulateRetry = false;
  let state = createEncounterState("test");
  let session = createSessionState();
  for (const id of ["actor", "target"]) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id,
        userId: id,
        characterId: `sheet-${id}`,
        label: id,
        initiative: id === "actor" ? 15 : 5,
      },
    }).state;
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  stored = {
    id: "test",
    version: 4,
    adminId: "gm",
    createdAt: { toDate: () => new Date(0) },
    updatedAt: { toDate: () => new Date(0) },
    state: applyEncounterEvent(state, { type: "start-encounter" }).state,
    session,
  };
  const collection = (path: string): { doc(id: string): object } => ({
    doc: (id) => ({
      id,
      path: `${path}/${id}`,
      collection: (child: string) => collection(`${path}/${id}/${child}`),
    }),
  });
  mocked.getAdminDb.mockReturnValue({
    collection,
    runTransaction: async (
      operation: (transaction: unknown) => Promise<unknown>,
    ) => {
      const transaction = {
        get: async (ref: { id: string; path: string }) => ({
          exists: true,
          id: ref.id,
          data: () =>
            ref.path.startsWith("encounters/")
              ? stored
              : { userId: ref.path.split("/")[1] },
        }),
        update,
      };
      if (simulateRetry) await operation({ ...transaction, update: vi.fn() });
      return operation(transaction);
    },
  });
  mocked.verifyIdToken.mockImplementation(async (token: string) => ({
    uid: token,
  }));
  mocked.mapFirestoreToCharacter.mockImplementation((id, data) => ({
    id,
    userId: data.userId,
    attributes: INITIAL_ATTRIBUTES.map((entry) => ({ ...entry, value: 0 })),
    skills: [],
    powers: [],
    advantages: [],
  }));
});
afterEach(() => vi.restoreAllMocks());

describe("Demoralize command POST", () => {
  it("rejects player, stale version, off-turn actor and forged roll without writes", async () => {
    const random = vi.spyOn(Math, "random");
    expect((await send(requestBody, "actor")).status).toBe(403);
    expect((await send({ ...requestBody, expectedVersion: 3 })).status).toBe(
      409,
    );
    expect(
      (await send({ ...requestBody, actorId: "target", targetId: "actor" }))
        .status,
    ).toBe(409);
    expect((await send({ ...requestBody, checkTotal: 100 })).status).toBe(400);
    expect(update).not.toHaveBeenCalled();
    expect(mocked.mapFirestoreToCharacter).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();
  });

  it("records an immune target without drawing dice", async () => {
    const random = vi.spyOn(Math, "random");
    const response = await send({ ...requestBody, interaction: "immune" });
    expect(response.status).toBe(200);
    expect(
      (await response.json()).encounter.session.demoralizeHistory,
    ).toMatchObject([{ outcome: "blocked" }]);
    expect(random).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("writes the active actor action plus target condition and retains prior history across requests", async () => {
    simulateRetry = true;
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.8)
      .mockReturnValueOnce(0.05)
      .mockReturnValueOnce(0.1);
    const first = await send(requestBody);
    expect(first.status).toBe(200);
    const body = await first.json();
    expect(body.encounter).toMatchObject({
      version: 5,
      state: { actionsByParticipant: { actor: { standard: 0, move: 1 } } },
      session: {
        participants: { target: { conditions: [{ conditionId: "disabled" }] } },
        demoralizeHistory: [
          {
            adjudicatorId: "gm",
            actorId: "actor",
            targetId: "target",
            outcome: "disabled",
            degree: 4,
          },
        ],
      },
    });
    expect((await send(requestBody)).status).toBe(409);
    expect((await send({ ...requestBody, expectedVersion: 5 })).status).toBe(
      409,
    );
    expect(update).toHaveBeenCalledTimes(1);
    expect(random).toHaveBeenCalledTimes(2);
  });
});
