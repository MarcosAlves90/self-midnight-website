import { describe, expect, it } from "vitest";
import type { CharacterAsset } from "@/modules/character-assets";
import { createCampaign } from "@/modules/campaigns";
import {
  setCampaignVehicleRemoteControl,
  parseCampaignVehicleRemoteControl,
} from "./campaign-remote-control";
import {
  createCampaignVehicleRecord,
  lendCampaignVehicle,
} from "./vehicle-lifecycle";

const now = new Date("2026-11-26T14:00:00Z");
const vehicle = {
  id: "drone",
  name: "Drone",
  kind: "equipment",
  pointCost: 5,
  profile: {
    kind: "vehicle",
    size: "medium",
    strength: 0,
    speed: [{ mode: "ground", effectId: "speed", rank: 1 }],
    toughness: 5,
    defense: 0,
    features: ["Remote Control"],
  },
} as CharacterAsset;
const campaign = {
  ...createCampaign({
    id: "campaign",
    name: "Campaign",
    ownerUserId: "gm",
    now,
  }),
  members: [
    {
      userId: "gm",
      role: "administrator" as const,
      characterIds: [],
      joinedAt: now,
    },
    {
      userId: "owner",
      role: "member" as const,
      characterIds: ["pc"],
      joinedAt: now,
    },
    {
      userId: "other",
      role: "member" as const,
      characterIds: ["other-pc"],
      joinedAt: now,
    },
  ],
  vehicleAssetIds: ["drone"],
};
const record = createCampaignVehicleRecord({
  campaign,
  asset: vehicle,
  ownerUserId: "owner",
  ownerCharacterId: "pc",
  now,
});
const input = {
  campaign,
  record,
  administratorId: "gm",
  expectedVersion: record.version,
  selection: { sessionId: "game-11", vehicle },
  now,
};

describe("campaign-level vehicle remote control", () => {
  it("persists the owner as operator without an encounter participant and replaces or revokes the assignment", () => {
    const assigned = setCampaignVehicleRemoteControl(input);
    const hydrated = parseCampaignVehicleRemoteControl(
      JSON.parse(JSON.stringify(assigned)).remoteControl,
    );
    expect(hydrated).toEqual({
      sessionId: "game-11",
      vehicleAssetId: "drone",
      operatorUserId: "owner",
      operatorCharacterId: "pc",
    });
    const replaced = setCampaignVehicleRemoteControl({
      ...input,
      record: assigned,
      expectedVersion: assigned.version,
      selection: { sessionId: "game-12", vehicle },
    });
    expect(replaced.remoteControl?.sessionId).toBe("game-12");
    const revoked = setCampaignVehicleRemoteControl({
      ...input,
      record: replaced,
      expectedVersion: replaced.version,
      selection: null,
    });
    expect(revoked).not.toHaveProperty("remoteControl");
    expect(revoked.version).toBe(record.version + 3);
  });

  it("clears the active assignment when a loan changes custody", () => {
    const assigned = setCampaignVehicleRemoteControl(input);
    const lent = lendCampaignVehicle(
      assigned,
      campaign,
      "owner",
      { userId: "other", characterId: "other-pc" },
      now,
    );
    expect(lent).not.toHaveProperty("remoteControl");
  });

  it("rejects unauthorized, stale or ineligible assignments", () => {
    expect(() =>
      setCampaignVehicleRemoteControl({ ...input, administratorId: "owner" }),
    ).toThrow("Somente");
    expect(() =>
      setCampaignVehicleRemoteControl({ ...input, expectedVersion: -1 }),
    ).toThrow("mudou");
    expect(() =>
      setCampaignVehicleRemoteControl({
        ...input,
        selection: {
          sessionId: "game-11",
          vehicle: { ...vehicle, id: "unregistered" },
        },
      }),
    ).toThrow("Remote Control");
    expect(() =>
      setCampaignVehicleRemoteControl({
        ...input,
        selection: {
          sessionId: "game-11",
          vehicle: {
            ...vehicle,
            profile: {
              ...vehicle.profile,
              features: ["Remote Control Extras"],
            },
          } as CharacterAsset,
        },
      }),
    ).toThrow("Remote Control");
    expect(() =>
      setCampaignVehicleRemoteControl({
        ...input,
        record: {
          ...record,
          custody: {
            kind: "member",
            userId: "other",
            characterId: "other-pc",
            since: now,
          },
        },
      }),
    ).toThrow("Recolha");
    expect(
      parseCampaignVehicleRemoteControl({ sessionId: "game-11" }),
    ).toBeUndefined();
  });
});
