import { describe, expect, it, vi } from "vitest";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import type { CharacterDocument } from "@/lib/types/character";
import type { CharacterAsset } from "@/modules/character-assets";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { createEncounterSession } from "@/modules/encounter-session-state";
import type { Campaign } from "@/modules/campaigns";
import type { CampaignVehicleRecord } from "@/modules/vehicle-sharing";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import {
  assertLiveCampaignRemoteVehicle,
  deployCampaignRemoteVehicle,
} from "./campaign-remote-vehicle";

vi.mock("@/services/repository/encounter-repo", () => ({
  resolveEncounterParticipantDrafts: async () => [
    {
      initiative: 10,
      vehicleOperator: {
        skill: {
          id: "VEICULOS",
          name: "Vehicles",
          attribute: "DES",
          value: 6,
          onlyTrained: true,
        },
        attribute: {
          id: "DES",
          name: "Dexterity",
          abbreviation: "DES",
          color: "#000",
          value: 2,
          type: "attribute",
        },
      },
    },
  ],
}));
vi.mock("@/lib/mappers/character-mapper", () => ({
  mapFirestoreToCharacter: (_id: string, data: unknown) => data,
}));
vi.mock("../campaigns/campaign-api", () => ({
  campaignFromDocument: (_id: string, data: unknown) => data,
  vehicleFromDocument: (data: unknown) => data,
}));

const now = new Date("2026-11-26T14:00:00Z");
const asset = {
  id: "drone",
  name: "Drone",
  kind: "equipment",
  pointCost: 5,
  profile: {
    kind: "vehicle",
    speed: [{ mode: "air", effectId: "flight", rank: 1 }],
    features: ["Remote Control"],
    size: "medium",
    strength: 0,
    toughness: 5,
    defense: 0,
  },
} as CharacterAsset;
const owner = {
  id: "owner-sheet",
  userId: "owner-user",
  assets: [asset],
} as CharacterDocument;
const encounter = {
  id: "encounter-1",
  adminId: "gm",
  title: "Training",
  participantUserIds: ["anchor-account"],
  state: applyEncounterEvent(createEncounterState("encounter-1"), {
    type: "add-participant",
    participant: { id: "anchor", label: "Anchor", initiative: 0 },
  }).state,
  session: createEncounterSession([{ participantId: "anchor" }]),
  createdAt: now,
  updatedAt: now,
  status: "active",
  version: 1,
} satisfies EncounterDocument;
const campaign: Campaign = {
  id: "camp",
  name: "Campaign",
  ownerUserId: "gm",
  members: [
    { userId: "gm", role: "administrator", characterIds: [], joinedAt: now },
    {
      userId: owner.userId,
      role: "member",
      characterIds: [owner.id],
      joinedAt: now,
    },
  ],
  invitations: [],
  vehicleAssetIds: ["drone"],
  version: 1,
  createdAt: now,
  updatedAt: now,
};
const record: CampaignVehicleRecord = {
  campaignId: campaign.id,
  assetId: asset.id,
  groupAssetIds: [asset.id],
  owner: { userId: owner.userId, characterId: owner.id },
  custody: { kind: "campaign-storage" },
  equipmentCost: 5,
  costShares: [],
  transferHistory: [],
  version: 2,
  createdAt: now,
  updatedAt: now,
  remoteControl: {
    sessionId: encounter.id,
    vehicleAssetId: asset.id,
    operatorUserId: owner.userId,
    operatorCharacterId: owner.id,
  },
};

describe("campaign remote vehicles in tactical encounters", () => {
  it("places only the vehicle, then uses its normal move budget and Speed", async () => {
    const { state, session } = await deployCampaignRemoteVehicle({
      encounter,
      record,
      asset,
      owner,
      administratorId: "gm",
      position: { x: 10, y: 0 },
    });
    const participant = state.participants["campaign-remote:camp:drone"];
    expect(participant.vehiclePosition).toEqual({ x: 10, y: 0 });
    expect(participant.characterId).toBeUndefined();
    expect(participant.position).toBeUndefined();
    const start = applyEncounterEvent(
      state,
      { type: "start-encounter" },
      session,
    ).state;
    const move = {
      type: "move-vehicle",
      participantId: participant.id,
      mode: "air",
      position: { x: 20, y: 0 },
    } as const;
    const maneuvered = applyEncounterEvent(
      start,
      {
        ...move,
        type: "vehicle-maneuver",
        maneuverId: "sudden-reverse-or-dodge",
        d20: 20,
      },
      session,
    ).state;
    expect(maneuvered.participants[participant.id].vehiclePosition).toEqual({
      x: 20,
      y: 0,
    });
    expect(maneuvered.actionsByParticipant[participant.id].move).toBe(0);
    const result = applyEncounterEvent(start, move, session).state;
    expect(result.participants[participant.id].vehiclePosition).toEqual({
      x: 20,
      y: 0,
    });
    expect(result.actionsByParticipant[participant.id].move).toBe(0);
    expect(() =>
      applyEncounterEvent(
        result,
        {
          ...move,
          position: { x: 30, y: 0 },
        },
        session,
      ),
    ).toThrow("move action");
  });

  it("requires live ownership, eligibility and the matching session at operation", async () => {
    const { state } = await deployCampaignRemoteVehicle({
      encounter,
      record,
      asset,
      owner,
      administratorId: "gm",
      position: { x: 10, y: 0 },
    });
    const participant = state.participants["campaign-remote:camp:drone"];
    const reference = { doc: () => reference, collection: () => reference };
    const db = { collection: () => reference } as unknown as Firestore;
    const check = (
      storedRecord: CampaignVehicleRecord,
      actorId = "gm",
      encounterId = encounter.id,
    ) => {
      const get = vi
        .fn()
        .mockResolvedValueOnce({
          exists: true,
          id: campaign.id,
          data: () => campaign,
        })
        .mockResolvedValueOnce({
          exists: true,
          id: record.assetId,
          data: () => storedRecord,
        })
        .mockResolvedValueOnce({
          exists: true,
          id: owner.id,
          data: () => owner,
        });
      return assertLiveCampaignRemoteVehicle({
        db,
        transaction: { get } as unknown as Transaction,
        encounterId,
        participant,
        actorId,
        encounterAdminId: "gm",
        now,
      });
    };
    await expect(check(record)).resolves.toBeUndefined();
    await expect(check(record, "owner-user")).rejects.toThrow("Somente");
    await expect(check(record, "gm", "other")).rejects.toThrow("revogado");
    const revoked = { ...record };
    delete revoked.remoteControl;
    await expect(check(revoked)).rejects.toThrow("revogado");
  });
});
