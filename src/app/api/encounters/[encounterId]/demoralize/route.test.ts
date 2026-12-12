import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openEncounterArchive } from "@/lib/encounter-archive/archive";
import { exportCurrentEncounterArchive } from "@/lib/encounter-archive/storage";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapStoredEncounter } from "../encounter-route-support";
import { POST as postEvent } from "../events/route";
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
  sheetScope: vi.fn(),
  optionalSheet: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => mocked);
vi.mock("@/lib/mappers/character-mapper", () => mocked);
vi.mock("@/lib/tabletop-gm-active-sheet", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/tabletop-gm-active-sheet")>()),
  authorizeGmActiveTurnSheet: mocked.sheetScope,
  readOptionalGmTabletopSheet: mocked.optionalSheet,
}));

let stored: Record<string, unknown>;
let simulateRetry = false;
let archiveRecord: { file: string } | undefined;
const update = vi.fn((_reference: unknown, patch: object) => {
  stored = { ...stored, ...patch };
  if (stored.updatedAt instanceof Date) {
    const at = stored.updatedAt;
    stored.updatedAt = { toDate: () => at };
  }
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
  mocked.sheetScope.mockImplementation(async (_db, _tx, _table, _user, _version, failure) => {
    throw failure(403, "As ações desta ficha não estão disponíveis.");
  });
  mocked.optionalSheet.mockResolvedValue(null);
  simulateRetry = false;
  archiveRecord = undefined;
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
      get: async () => ({ data: () => archiveRecord }),
      collection: (child: string) => collection(`${path}/${id}/${child}`),
    }),
  });
  mocked.getAdminDb.mockReturnValue({
    collection,
    runTransaction: async (
      operation: (transaction: unknown) => Promise<unknown>,
    ) => {
      let wrote = false;
      const transaction = {
        get: async (ref: { id: string; path: string }) => {
          if (wrote) throw new Error("Firestore reads must precede writes");
          if (ref.path.startsWith("privateAccountErasureLocks/"))
            return { exists: false, id: ref.id, data: () => undefined };
          return {
            exists: true,
            id: ref.id,
            data: () =>
              ref.path.startsWith("encounters/")
                ? stored
                : ref.path.startsWith("encounterArchives/")
                  ? archiveRecord
                  : { userId: ref.path.split("/")[1] },
          };
        },
        set: (_ref: unknown, record: { file: string }) => {
          wrote = true;
          archiveRecord = record;
        },
        update: (reference: unknown, changed: object) => {
          wrote = true;
          update(reference, changed);
        },
      };
      if (simulateRetry)
        await operation({ ...transaction, set: vi.fn(), update: vi.fn() });
      return operation(transaction);
    },
  });
  mocked.verifyIdToken.mockImplementation(async (token: string) => ({
    uid: token,
    admin: token === "gm",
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
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("Demoralize command POST", () => {
  it("does not let the tabletop host perform Demoralize with a guest's linked sheet", async () => {
    stored.tabletop = true;
    stored.participantUserIds = ["gm", "actor", "target"];
    const random = vi.spyOn(Math, "random");
    expect((await send(requestBody)).status).toBe(403);
    expect(mocked.mapFirestoreToCharacter).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();
  });

  it("lets a scoped GM use only owner options for an eligible sheet whose owner is absent", async () => {
    stored.tabletop = true;
    stored.participantUserIds = ["target"];
    mocked.sheetScope.mockResolvedValue({ participantId: "actor", ownerId: "actor",
      sheet: { id: "sheet-actor", exists: true, data: () => ({ userId: "actor" }) } });
    const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
    expect((await send({ ...requestBody, leverage: 5 })).status).toBe(403);
    expect((await send(requestBody)).status).toBe(403);
    expect(update).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();
    mocked.optionalSheet.mockResolvedValue({ id: "sheet-target", exists: true, data: () => ({ userId: "target" }) });
    const resolved = await send(requestBody);
    expect(resolved.status, await resolved.clone().text()).toBe(200);
    expect(update).toHaveBeenCalledTimes(1);
    expect(stored.state).toMatchObject({ actionsByParticipant: { actor: { standard: 0 } } });
    expect(stored.participantUserIds).toEqual(["target"]);
  });

  it("lets a tabletop owner use standard Demoralize but reserves circumstance adjustments", async () => {
    stored.tabletop = true;
    stored.participantUserIds = ["gm", "actor", "target"];
    const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
    expect((await send({ ...requestBody, leverage: 5 }, "actor")).status).toBe(403);
    expect((await send({ ...requestBody, interaction: "cannot-understand" }, "actor")).status).toBe(403);
    expect(update).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();

    const response = await send(requestBody, "actor");
    expect(response.status).toBe(200);
    expect(update).toHaveBeenCalledOnce();
    expect(random).toHaveBeenCalled();
  });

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

  it("keeps the signed archive contiguous across Demoralize and later turn updates", async () => {
    const owner = "gm";
    const secret = "a 32-byte minimum test key for Demoralize archives";
    vi.stubEnv("ENCOUNTER_ARCHIVE_SECRET", secret);
    let state = createEncounterState("test");
    for (const id of ["actor", "target"]) {
      state = applyEncounterEvent(state, {
        type: "add-participant",
        participant: {
          id,
          userId: owner,
          characterId: `sheet-${id}`,
          label: id,
          initiative: id === "actor" ? 15 : 5,
        },
      }).state;
    }
    stored = {
      ...stored,
      participantUserIds: [owner],
      state: applyEncounterEvent(state, { type: "start-encounter" }).state,
    };

    function advanceTurn() {
      return postEvent(
        new Request("http://localhost/api/encounters/test/events", {
          method: "POST",
          headers: { Authorization: "Bearer gm" },
          body: JSON.stringify({ event: { type: "advance-turn" } }),
        }),
        params,
      );
    }
    async function expectAdvanceTurn() {
      const response = await advanceTurn();
      expect(response.status, await response.text()).toBe(200);
    }
    async function exportHistory() {
      return openEncounterArchive(
        await exportCurrentEncounterArchive(
          getAdminDb(),
          mapStoredEncounter("test", stored),
          owner,
          secret,
        ),
        owner,
        secret,
      );
    }

    await expectAdvanceTurn();
    const before = await exportHistory();
    expect(before.archive.checkpoint.revision).toBe(4);
    expect(before.current.revision).toBe(5);

    const result = await send({
      ...requestBody,
      actorId: "target",
      targetId: "actor",
      expectedVersion: 5,
      interaction: "immune",
    });
    expect(result.status).toBe(200);
    const after = await exportHistory();
    expect(after.archive.checkpoint.revision).toBe(4);
    expect(after.archive.events).toMatchObject([
      { action: "advance-turn", frame: { revision: 5 } },
      {
        action: "demoralize",
        frame: {
          revision: 6,
          author: owner,
          session: {
            demoralizeHistory: [{ adjudicatorId: owner, actorId: "target" }],
          },
        },
      },
    ]);

    await expectAdvanceTurn();
    const continued = await exportHistory();
    expect(continued.archive.checkpoint.revision).toBe(4);
    expect(continued.archive.events).toMatchObject([
      { action: "advance-turn", frame: { revision: 5 } },
      { action: "demoralize", frame: { revision: 6 } },
      { action: "advance-turn", frame: { revision: 7 } },
    ]);
    expect(continued.current.session?.demoralizeHistory).toEqual(
      after.current.session?.demoralizeHistory,
    );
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
