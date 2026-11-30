import { protectionAgencyCases, protectionAgencyFixture } from "@/test/fixtures/protection-agency";
import { concentrationDelayFixture } from "@/test/fixtures/concentration-delay";
import { openEncounterArchive } from "@/lib/encounter-archive/archive";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";
import {
  applyEncounterEvent,
  createCharacterEncounterParticipantId,
  createEncounterState,
  startEncounterStateWithInitiative,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";

const adminFirestore = vi.hoisted(() => {
  let storedDocument: Record<string, unknown> = {};
  let identity = { uid: "owner-1", admin: false };
  const reference = { id: "encounter-1" };
  const archiveReference = { id: reference.id, archive: true };
  const transactionGet = vi.fn(
    async (requested: { id: string; lock?: boolean }) => ({
      id: requested.id,
      exists: requested.lock !== true,
      data: () =>
        requested === archiveReference || requested.lock
          ? undefined
          : storedDocument,
    }),
  );
  const transactionUpdate = vi.fn();
  const transactionSet = vi.fn();
  const runTransaction = vi.fn(
    async (callback: (transaction: unknown) => unknown) =>
      callback({
        get: transactionGet,
        update: transactionUpdate,
        set: transactionSet,
      }),
  );
  const collection = vi.fn((name: string) => ({
    doc: vi.fn((id: string) =>
      name === "encounterArchives"
        ? archiveReference
        : name === "privateAccountErasureLocks"
          ? { id, lock: true }
          : reference,
    ),
  }));
  const db = { collection, runTransaction };
  const getAdminDb = vi.fn(() => db);
  const verifyIdToken = vi.fn(async (_token: string) => identity);

  return {
    collection,
    db,
    getAdminDb,
    runTransaction,
    setIdentity(value: { uid: string; admin: boolean }) {
      identity = value;
    },
    setStoredDocument(value: Record<string, unknown>) {
      storedDocument = value;
    },
    transactionGet,
    transactionUpdate,
    transactionSet,
    verifyIdToken,
    reset() {
      storedDocument = {};
      identity = { uid: "owner-1", admin: false };
      collection.mockClear();
      getAdminDb.mockClear();
      runTransaction.mockClear();
      transactionGet.mockClear();
      transactionUpdate.mockClear();
      transactionSet.mockClear();
      verifyIdToken.mockClear();
    },
  };
});

const concentrationRoll = vi.hoisted(() => vi.fn());
vi.mock("node:crypto", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:crypto")>()),
  randomInt: concentrationRoll,
}));

vi.mock("@/lib/firebaseAdmin", () => ({
  getAdminDb: adminFirestore.getAdminDb,
  verifyIdToken: adminFirestore.verifyIdToken,
}));

beforeEach(() => {
  adminFirestore.reset();
  concentrationRoll.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("maintained Protection event", () => {
  it("writes only authoritative session ranks, then ignores the same request after reload", async () => {
    const archiveSecret = "protection archive integration test key";
    vi.stubEnv("ENCOUNTER_ARCHIVE_SECRET", archiveSecret);
    const participantId = createCharacterEncounterParticipantId(
      "owner-1",
      "hero-1",
    );
    const seed = applyEncounterEvent(createEncounterState("encounter-1"), {
      type: "add-participant",
      participant: {
        id: participantId,
        userId: "owner-1",
        characterId: "hero-1",
        label: "Hero",
        initiative: 10,
      },
    }).state;
    const state = startEncounterStateWithInitiative(seed, () => 10).state;
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId,
      kind: "character",
      protectionEffects: [
        {
          powerId: "force-field",
          label: "Campo",
          duration: "sustentado",
          rank: 4,
          impervious: 0,
          status: "inactive",
        },
      ],
    }).state;
    const initial = {
      adminId: "owner-1",
      title: "Campo",
      participantUserIds: ["owner-1"],
      state,
      session,
      status: "active",
      version: 7,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const call = () =>
      POST(
        new Request("http://localhost/api/encounters/encounter-1/events", {
          method: "POST",
          headers: {
            Authorization: "Bearer id-token",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            event: {
              type: "manage-protection",
              participantId,
              powerId: "force-field",
              operation: "activate",
              round: state.round,
              requestId: "stable-command",
            },
          }),
        }),
        { params: Promise.resolve({ encounterId: "encounter-1" }) },
      );
    adminFirestore.setStoredDocument(initial);
    adminFirestore.setIdentity({ uid: "outsider", admin: true });
    expect((await call()).status).toBe(403);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();

    const surprised = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "surprise",
        participantId,
        conditionId: "surpreso",
        label: "Surpreso",
        components: ["condition"],
      },
    }).state;
    adminFirestore.setIdentity({ uid: "owner-1", admin: false });
    adminFirestore.setStoredDocument({ ...initial, session: surprised });
    expect((await call()).status).toBe(409);
    expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();

    adminFirestore.setStoredDocument(initial);
    adminFirestore.setIdentity({ uid: "owner-1", admin: false });
    const response = await call();
    expect(response.status).toBe(200);
    const { encounter } = await response.json();
    expect(encounter.version).toBe(8);
    expect(
      encounter.session.participants[participantId].protectionEffects[0],
    ).toMatchObject({ status: "active", rank: 4 });
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledOnce();

    expect(adminFirestore.transactionSet).toHaveBeenCalledOnce();
    const file = adminFirestore.transactionSet.mock.lastCall?.[1].file;
    const archived = openEncounterArchive(file, "owner-1", archiveSecret);
    expect(archived.archive.events).toMatchObject([
      { action: "manage-protection", frame: { revision: 8 } },
    ]);
    expect(archived.current.session).toEqual(encounter.session);
    adminFirestore.setStoredDocument(encounter);
    expect((await call()).status).toBe(200);
    expect(adminFirestore.transactionSet).toHaveBeenCalledOnce();
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledOnce();
  });
});

describe("concentration deadlines on Delay", () => {
  it.each([true, false])(
    "preserves consequences and retires only missed deadlines (wraps=%s)",
    async (wraps) => {
      vi.stubEnv(
        "ENCOUNTER_ARCHIVE_SECRET",
        "concentration delay integration key",
      );
      const { document, owner, caster, targetId, delay, activate, reactivate } =
        concentrationDelayFixture(wraps);
      const call = (
        event: typeof delay | typeof activate | typeof reactivate,
      ) =>
        POST(
          new Request("http://localhost/api/encounters/encounter-1/events", {
            method: "POST",
            headers: {
              Authorization: "Bearer id-token",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ event }),
          }),
          { params: Promise.resolve({ encounterId: document.id }) },
        );
      adminFirestore.setStoredDocument({ ...document });
      adminFirestore.setIdentity({ uid: owner, admin: false });
      expect((await call(delay)).status).toBe(403);
      expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
      adminFirestore.setIdentity({ uid: caster, admin: false });
      const response = await call(delay);
      expect(response.status).toBe(200);
      const { encounter } = await response.json();
      expect(encounter.state.round).toBe(wraps ? 3 : 2);
      expect(encounter.state.activeParticipantId).toBe(targetId);
      for (const ledger of [
        "nullifySuppressions",
        "concentrationWeakens",
        "concentrationAfflictions",
      ])
        expect(encounter.state[ledger]).toHaveLength(wraps ? 0 : 1);
      expect(encounter.session.participants[targetId]).toEqual(
        document.session!.participants[targetId],
      );
      adminFirestore.setStoredDocument(encounter);
      adminFirestore.setIdentity({ uid: owner, admin: false });
      const protection = await call(activate);
      expect(protection.status).toBe(wraps ? 200 : 409);
      let activated = protection;
      if (!wraps) {
        concentrationRoll.mockReturnValueOnce(1).mockReturnValueOnce(20);
        const contest = await call(reactivate);
        expect(contest.status).toBe(200);
        const { encounter: released } = await contest.json();
        expect(released.state.nullifySuppressions).toEqual([]);
        expect(
          released.session.participants[targetId].extraEffort.usedTurnKey,
        ).toBe(reactivate.turnKey);
        expect(released.version).toBe(encounter.version + 1);
        adminFirestore.setStoredDocument(released);
        expect((await call(reactivate)).status).toBe(200);
        expect(concentrationRoll).toHaveBeenCalledTimes(2);
        expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(2);
        activated = await call(activate);
      }
      expect(activated.status).toBe(200);
      const body = await activated.json();
      expect(
        body.encounter.session.participants[targetId].protectionEffects[0]
          .status,
      ).toBe("active");
    },
  );
});

it.each([true, false])("reconciles the actual movement modes on HTTP Delay (wraps=%s)", async (wraps) => {
  vi.stubEnv("ENCOUNTER_ARCHIVE_SECRET", "movement delay integration key");
  const { movementDelayFixture } = await import("@/test/fixtures/concentration-delay");
  const { listChargeMovementModes, getGroundMovementRank } =
    await import("@/modules/encounter-session-state/application/prepare-ground-charge");
  const { document, caster, targetId, delay } = movementDelayFixture(wraps);
  adminFirestore.setStoredDocument({ ...document });
  adminFirestore.setIdentity({ uid: caster, admin: false });
  const result = await POST(new Request("http://localhost/api/encounters/encounter-1/events", {
    method: "POST", headers: { Authorization: "Bearer id-token", "Content-Type": "application/json" },
    body: JSON.stringify({ event: delay }),
  }), { params: Promise.resolve({ encounterId: document.id }) });
  expect(result.status, await result.clone().text()).toBe(200);
  const { encounter } = await result.json();
  expect(encounter.state.actionsByParticipant[targetId]).toMatchObject({ standard: 1, move: 1, free: 1 });
  expect(listChargeMovementModes({ powers: [] }, { session: encounter.session, participantId: targetId })
    .map(({ mode }) => mode)).toEqual(["ground", "flight"]);
  expect(getGroundMovementRank({ powers: [] }, { session: encounter.session, participantId: delay.participantId }))
    .toBe(wraps ? 0 : 2);
  expect(adminFirestore.transactionUpdate).toHaveBeenCalledTimes(1);
});

it.each(protectionAgencyCases)("does not persist $operation while $conditionId via HTTP", async ({ conditionId, operation }) => {
  vi.stubEnv("ENCOUNTER_ARCHIVE_SECRET", "protection agency integration key");
  const { document, event } = protectionAgencyFixture(conditionId, operation);
  const call = () => POST(new Request(
    `http://localhost/api/encounters/${document.id}/events`, {
      method: "POST",
      headers: { Authorization: "Bearer id-token", "Content-Type": "application/json" },
      body: JSON.stringify({ event }),
    },
  ), { params: Promise.resolve({ encounterId: document.id }) });
  adminFirestore.setStoredDocument({ ...document });
  for (const identity of [{ uid: "actor", admin: false }, { uid: "gm", admin: true }]) {
    adminFirestore.setIdentity(identity);
    const rejected = await call();
    expect(rejected.status).toBe(409);
    expect(await rejected.json()).toMatchObject({ message: expect.stringContaining("Ação imposta") });
  }
  expect(adminFirestore.transactionUpdate).not.toHaveBeenCalled();
  expect(adminFirestore.transactionSet).not.toHaveBeenCalled();

  const session = applySessionEvent(document.session!, {
    type: "remove-condition", participantId: "actor", conditionInstanceId: "imposed",
  }).state;
  adminFirestore.setStoredDocument({ ...document, session });
  adminFirestore.setIdentity({ uid: "actor", admin: false });
  const accepted = await call();
  expect(accepted.status).toBe(200);
  const { encounter } = await accepted.json();
  expect(encounter.version).toBe(8);
  expect(encounter.session.participants.actor.protectionReceipts.commands).toHaveLength(1);
  expect(adminFirestore.transactionUpdate).toHaveBeenCalledOnce();
});
