import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./[encounterId]/events/route";
import { parseEncounterEvent } from "./encounter-api";
import { createEncounterState } from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { resolveEncounterVehicleCollision } from "@/modules/encounter-session-state/application/resolve-vehicle-collision";
import type {
  CharacterAsset,
  EquipmentVehicleProfile,
} from "@/modules/character-assets";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { ACCOUNT_ERASURE_LOCKS_COLLECTION } from "@/lib/account-erasure-media";

const mock = vi.hoisted(() => ({ get: vi.fn(), update: vi.fn() }));
vi.mock("@/lib/firebaseAdmin", () => ({
  verifyIdToken: async (uid: string) => ({ uid, admin: uid !== "player" }),
  getAdminDb: () => ({
    collection: (name: string) => ({
      doc: (id: string) =>
        name === ACCOUNT_ERASURE_LOCKS_COLLECTION ? `lock/${id}` : "scene",
    }),
    runTransaction: (callback: (tx: unknown) => Promise<unknown>) =>
      callback(mock),
  }),
}));
vi.mock("@/lib/encounter-archive/storage", () => ({
  prepareEncounterArchiveCapture: async () => () => undefined,
}));

const profile: EquipmentVehicleProfile = {
  kind: "vehicle",
  size: "large",
  strength: 4,
  speed: [{ mode: "ground", effectId: "speed", rank: 6 }],
  defense: -1,
  toughness: 7,
  features: ["alarme"],
};
const asset: CharacterAsset = {
  id: "car",
  kind: "equipment",
  name: "Carro",
  pointCost: 10,
  profile,
};
const cmd = {
  type: "resolve-vehicle-collision",
  idempotencyKey: "collision-1",
  vehicleId: "driver",
  targetId: "wall",
  movementMode: "ground",
  damageRank: 4,
} as const;

function fixture(): EncounterDocument {
  const session = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "driver",
    kind: "character",
    equipmentAssets: [asset],
  }).state;
  return {
    id: "scene",
    adminId: "gm",
    title: "Cena",
    participantUserIds: ["player"],
    status: "active",
    version: 1,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    state: {
      ...createEncounterState("scene"),
      started: true,
      participants: {
        driver: {
          id: "driver",
          label: "Motorista",
          initiative: 10,
          userId: "player",
          vehicleAssetId: asset.id,
          vehicleProfile: profile,
          vehicleLabel: asset.name,
          position: { x: 10, y: 5 },
        },
        wall: {
          id: "wall",
          label: "Parede",
          initiative: 0,
          kind: "object",
          position: { x: 10, y: 5 },
        },
      },
    },
    session: applySessionEvent(session, {
      type: "register-participant",
      participantId: "wall",
      kind: "object",
      objectProfile: {
        material: "stone",
        baseToughness: 5,
        thicknessRankAdjustment: 3,
      },
    }).state,
  };
}

describe("colisão adjudicada pelo GM", () => {
  beforeEach(() => {
    mock.get.mockReset();
    mock.update.mockReset();
  });
  it("retém o contexto, aplica Dano existente a cada lado e não rerrola ao reabrir", () => {
    const first = fixture();
    const die = vi.fn().mockReturnValueOnce(2).mockReturnValueOnce(20);
    const changed = resolveEncounterVehicleCollision(first, cmd, die);
    expect(changed.state).toBe(first.state);
    const receipt = changed.vehicleCollisionLedger?.[cmd.idempotencyKey];
    expect(receipt).toMatchObject({
      movementRank: 6,
      position: { x: 10, y: 5 },
      results: [
        { failed: true, dc: 19, toughness: 7 },
        { failed: false, dc: 19, toughness: 8 },
      ],
    });
    expect(
      changed.session?.equipmentLifecycle?.driver.entries[0],
    ).toMatchObject({
      condition: "damaged",
      damage: { circumstancePenalty: 1 },
    });
    const saved = JSON.parse(JSON.stringify(changed)) as EncounterDocument;
    expect(resolveEncounterVehicleCollision(saved, cmd, die)).toBe(saved);
    expect(() =>
      resolveEncounterVehicleCollision(saved, { ...cmd, damageRank: 5 }, die),
    ).toThrow(/chave/);
    expect(die).toHaveBeenCalledTimes(2);
    expect(first.session?.equipmentLifecycle).toBeUndefined();
  });
  it("recusa contato ausente, posição adjacente, modo indevido e dados de resultado do cliente sem rolar", () => {
    const input = fixture(),
      die = vi.fn();
    const wall = input.state.participants.wall;
    const moved = {
      ...input,
      state: {
        ...input.state,
        participants: {
          ...input.state.participants,
          wall: { ...wall, position: { x: 11, y: 5 } },
        },
      },
    };
    expect(() => resolveEncounterVehicleCollision(moved, cmd, die)).toThrow(
      /contato/,
    );
    expect(() =>
      resolveEncounterVehicleCollision(
        input,
        { ...cmd, movementMode: "air" },
        die,
      ),
    ).toThrow(/modo/);
    expect(() =>
      parseEncounterEvent({ event: { ...cmd, toughness: 0 } }),
    ).toThrow(/Campos/);
    expect(die).not.toHaveBeenCalled();
  });
  it("resolve os dois veículos usando o marcador remoto e suas próprias resistências", () => {
    const original = fixture();
    const otherAsset = { ...asset, id: "rival-car" };
    const session = applySessionEvent(original.session!, {
      type: "register-participant",
      participantId: "rival",
      kind: "character",
      equipmentAssets: [otherAsset],
    }).state;
    const driver = original.state.participants.driver;
    const state = {
      ...original.state,
      participants: {
        ...original.state.participants,
        driver: {
          ...driver,
          vehicleControlMode: "remote" as const,
          position: { x: 0, y: 0 },
          vehiclePosition: { x: 10, y: 5 },
        },
        rival: {
          id: "rival",
          label: "Rival",
          initiative: 0,
          vehicleAssetId: otherAsset.id,
          vehicleProfile: profile,
          position: { x: 10, y: 5 },
        },
      },
    };
    const result = resolveEncounterVehicleCollision(
      { ...original, state, session },
      { ...cmd, targetId: "rival" },
      () => 2,
    );
    expect(result.session?.equipmentLifecycle?.driver.entries).toHaveLength(1);
    expect(result.session?.equipmentLifecycle?.rival.entries).toHaveLength(1);
    expect(
      result.vehicleCollisionLedger?.[cmd.idempotencyKey].results.map(
        ({ failed }) => failed,
      ),
    ).toEqual([true, true]);
  });

  it("protege o comando na API e persiste a colisão uma única vez", async () => {
    let saved = fixture();
    mock.get.mockImplementation(async (ref: string) => {
      if (ref.startsWith("lock/")) return { exists: false };
      if (ref !== "scene") throw new Error("Unexpected document reference");
      return { id: "scene", exists: true, data: () => saved };
    });
    mock.update.mockImplementation(
      (_ref, patch: Partial<EncounterDocument>) => {
        saved = JSON.parse(JSON.stringify({ ...saved, ...patch }));
      },
    );
    const post = (uid: string) =>
      POST(
        new Request("https://example.test/api/encounters/scene/events", {
          method: "POST",
          headers: { Authorization: `Bearer ${uid}` },
          body: JSON.stringify({ event: cmd }),
        }),
        { params: Promise.resolve({ encounterId: "scene" }) },
      );
    expect((await post("player")).status).toBe(403);
    expect((await post("other-gm")).status).toBe(403);
    expect(mock.update).not.toHaveBeenCalled();
    const accepted = await post("gm");
    expect(accepted.status).toBe(200);
    expect(
      (await accepted.json()).encounter.vehicleCollisionLedger[
        cmd.idempotencyKey
      ].results,
    ).toHaveLength(2);
    expect((await post("gm")).status).toBe(200);
    expect(mock.update).toHaveBeenCalledTimes(1);
    expect(saved.version).toBe(2);
  });
});
