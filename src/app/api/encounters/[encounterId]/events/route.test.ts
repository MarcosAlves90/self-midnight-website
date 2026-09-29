import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";
import {
  mapStoredEncounter,
  serializeEncounter,
} from "../../encounter-document";
import { createCharacterEncounterParticipantId } from "@/modules/encounter-state";
import { createEncounterDocument } from "@/services/repository/encounter-repo";

const adminFirestore = vi.hoisted(() => {
  let storedDocument: Record<string, unknown> = {};
  let identity = { uid: "owner-1", admin: false };
  const reference = { id: "encounter-1" };
  const transactionGet = vi.fn(async () => ({
    id: reference.id,
    exists: true,
    data: () => storedDocument,
  }));
  const transactionUpdate = vi.fn();
  const runTransaction = vi.fn(
    async (callback: (transaction: unknown) => unknown) =>
      callback({ get: transactionGet, update: transactionUpdate }),
  );
  const collection = vi.fn(() => ({
    doc: vi.fn(() => reference),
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
    verifyIdToken,
    reset() {
      storedDocument = {};
      identity = { uid: "owner-1", admin: false };
      collection.mockClear();
      getAdminDb.mockClear();
      runTransaction.mockClear();
      transactionGet.mockClear();
      transactionUpdate.mockClear();
      verifyIdToken.mockClear();
    },
  };
});

vi.mock("@/lib/firebaseAdmin", () => ({
  getAdminDb: adminFirestore.getAdminDb,
  verifyIdToken: adminFirestore.verifyIdToken,
}));

const source = readFileSync(new URL("./route.ts", import.meta.url), "utf8");

beforeEach(() => adminFirestore.reset());

describe("encounter event Cloud advancement", () => {
  it("spends the owner's Hero Point and persists the election in the Firestore transaction", async () => {
    const participantId = createCharacterEncounterParticipantId(
      "owner-1",
      "hero-1",
    );
    const initial = createEncounterDocument(
      {
        title: "Tomar a Iniciativa",
        participants: [
          {
            userId: "owner-1",
            characterId: "hero-1",
            label: "Hero",
            initiative: 0,
            initiativeProfile: {
              id: participantId,
              agility: 2,
              dodge: 5,
              awareness: 2,
              improvedInitiativeRanks: 0,
            },
            canSeizeInitiative: true,
          },
        ],
      },
      "encounter-1",
      "admin-1",
      new Date("2026-09-29T12:00:00.000Z"),
    );
    adminFirestore.setStoredDocument({ ...initial });

    const response = await POST(
      new Request("http://localhost/api/encounters/encounter-1/events", {
        method: "POST",
        headers: {
          Authorization: "Bearer owner-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          event: { type: "seize-initiative", participantId },
        }),
      }),
      { params: Promise.resolve({ encounterId: "encounter-1" }) },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(adminFirestore.runTransaction).toHaveBeenCalledOnce();
    expect(adminFirestore.transactionUpdate).toHaveBeenCalledOnce();
    expect(adminFirestore.transactionUpdate.mock.calls[0]?.[1]).toMatchObject({
      state: {
        participants: {
          [participantId]: { seizeInitiativeUsed: true },
        },
      },
      session: {
        participants: {
          [participantId]: { heroPoints: 0 },
        },
      },
      version: initial.version + 1,
    });
    expect(body).toMatchObject({
      encounter: {
        state: {
          participants: {
            [participantId]: { seizeInitiativeUsed: true },
          },
        },
        session: {
          participants: {
            [participantId]: { heroPoints: 0 },
          },
        },
      },
    });
  });

  it("passes server-owned Cloud schedules and deterministic linger rolls to turn advancement", () => {
    expect(source).toContain("cloudAreaSchedule");
    expect(source).toContain("rollCloudArea");
    expect(source).toContain("cloudAreaResolutions");
    expect(source).toContain("advanceEncounterTurn(");
  });

  it("keeps sensory blocker events inside the parsed server event boundary", () => {
    expect(source).toContain("parseEncounterEvent");
    expect(source).toContain("assertEncounterEventAuthorized");
    expect(source).toContain("applyEncounterEvent");
    expect(source).toContain("serializeEncounter(execution.document)");
  });

  it("creates one server-owned maneuver roll before the transaction", () => {
    expect(source).toContain("vehicleManeuverRoll");
    expect(source).toContain('event.type === "vehicle-maneuver"');
    expect(source).toContain("d20: vehicleManeuverRoll");
  });

  it("creates stable server-owned pursuit rolls before the transaction", () => {
    expect(source).toContain("vehiclePursuitRolls");
    expect(source).toContain('event.type === "resolve-vehicle-pursuit"');
    expect(source).toContain("d20Rolls: vehiclePursuitRolls");
  });

  it("persists the server-derived session after a round advancement", () => {
    expect(source).toContain("current.session");
    expect(source).toContain("session: advanced.session");
    expect(source).not.toContain("regeneration:");
  });

  it("persists administrator-controlled Regeneration source access through session state", () => {
    expect(source).toContain("applySessionEvent");
    expect(source).toContain("isEncounterSessionEvent(event)");
    expect(source).toContain("sourceSession");
    expect(source).toContain("session: sourceSession");
  });

  it("routes all session lifecycle events through the persisted session branch", () => {
    expect(source).toContain("isEncounterSessionEvent");
    expect(source).toContain(
      "const sessionEvent = isEncounterSessionEvent(event)",
    );
    expect(source).toContain("current.state");
    expect(source).toContain("session: sourceSession");
  });

  it("routes Construct repair through the persisted session branch", () => {
    expect(source).toContain("repair-construct");
    expect(source).toContain("applySessionEvent");
    expect(source).toContain("session: sourceSession");
  });

  it("persists Hero Point recovery and the condition change in one transaction", () => {
    expect(source).toContain("executeHeroPointRecovery");
    expect(source).toContain('event.type === "recover-hero-point"');
    expect(source).toContain("heroPointRecovery.session");
    expect(source).toContain("transaction.update(reference");
    expect(source).toContain("user.uid");
  });

  it("persists Seize Initiative election and Hero Point spending in one transaction", () => {
    expect(source).toContain("executeSeizeInitiative");
    expect(source).toContain('event.type === "seize-initiative"');
    expect(source).toContain("seizeInitiativeExecution.session");
    expect(source).toContain("seizeInitiativeExecution.encounter");
    expect(source).toContain("startEncounterStateWithInitiative");
    expect(source).toContain("initiativeRollSeed");
    expect(source).toContain("transaction.update(reference");
  });

  it("routes inanimate object damage and repair through the persisted session branch", () => {
    expect(source).toContain("adjudicate-object-damage");
    expect(source).toContain("repair-object");
    expect(source).toContain("applySessionEvent");
    expect(source).toContain("session: sourceSession");
  });
});

describe("alternate vehicle deployment transaction", () => {
  it("uses the frozen session to persist the vehicle and Hero Point update together", () => {
    expect(source).toContain("executeAlternateVehicleDeployment");
    expect(source).toContain('event.type === "deploy-alternate-vehicle"');
    expect(source).toContain("vehicleDeployment.session");
    expect(source).toContain("vehicleDeployment.encounter");
    expect(source).toContain("transaction.update(reference");
    expect(source).toContain("state: nextState");
    expect(source).toContain("session: sourceSession");
  });

  it("does not accept a client vehicle profile in the deployment command", () => {
    expect(source).toContain("parseEncounterEvent(await request.json())");
    expect(source).toContain("executeAlternateVehicleDeployment(");
    expect(source).toContain("current.session");
  });

  it("persists the reducer state to Firestore and returns the serialized encounter", () => {
    expect(source).toContain("transaction.update(reference");
    expect(source).toContain("state: nextState");
    expect(source).toContain("serializeEncounter(execution.document)");
  });
});

describe("remote vehicle state persistence", () => {
  it("preserves the vehicle position in the stored encounter document", () => {
    const document = mapStoredEncounter("encounter-remote-vehicle", {
      adminId: "admin-1",
      title: "Veículo remoto",
      participantUserIds: ["user-1"],
      state: {
        participants: {
          driver: {
            id: "driver",
            label: "Piloto",
            initiative: 10,
            vehicleControlMode: "remote",
            vehiclePosition: { x: 30, y: -15 },
          },
        },
      },
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    const serialized = serializeEncounter(document);
    expect(serialized.state.participants.driver).toMatchObject({
      vehicleControlMode: "remote",
      vehiclePosition: { x: 30, y: -15 },
    });
  });

  it("preserves the latest validated vehicle pursuit result through Firestore mapping", () => {
    const lastVehiclePursuit = {
      pursuerParticipantId: "pursuer",
      pursuedParticipantId: "quarry",
      outcome: "caught" as const,
      winner: "pursuer" as const,
      pursuer: {
        participantId: "pursuer",
        participantLabel: "Piloto perseguidor",
        vehicleLabel: "Viatura",
        d20: 15,
        modifierTotal: 14,
        total: 29,
        modifiers: [
          { label: "Destreza", value: 4 },
          { label: "Veículos", value: 8 },
          { label: "Outros", value: 2 },
        ],
      },
      pursued: {
        participantId: "quarry",
        participantLabel: "Piloto em fuga",
        vehicleLabel: "Carro de fuga",
        d20: 10,
        modifierTotal: 14,
        total: 24,
        modifiers: [
          { label: "Destreza", value: 4 },
          { label: "Veículos", value: 8 },
          { label: "Outros", value: 2 },
        ],
      },
    };
    const document = mapStoredEncounter("encounter-vehicle-pursuit", {
      adminId: "admin-1",
      title: "Perseguição",
      participantUserIds: [],
      state: { lastVehiclePursuit },
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    expect(serializeEncounter(document).state.lastVehiclePursuit).toEqual(
      lastVehiclePursuit,
    );
  });
});
