import { describe, expect, it } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import type { CampaignVehicleFundingRecord } from "@/modules/campaigns";
import type { CharacterAsset } from "@/modules/character-assets";
import { calculateEquipmentPointBreakdown } from "@/modules/character-assets/domain/asset-budget";
import {
  projectCampaignVehicleFunding,
  stripProjectedCampaignAssets,
} from "./campaign-repo";

const baseAsset = {
  id: "vehicle-base",
  name: "Carro de fuga",
  kind: "equipment",
  pointCost: 10,
  profile: { kind: "vehicle" },
} as CharacterAsset;

const alternateAsset = {
  id: "vehicle-alternate",
  name: "Motocicleta",
  kind: "equipment",
  pointCost: 1,
  profile: { kind: "vehicle" },
  alternateVehicle: {
    baseVehicleAssetId: "vehicle-base",
    fullPointCost: 6,
  },
} as CharacterAsset;

function funding(
  role: CampaignVehicleFundingRecord["role"],
  contributionPoints: number,
): CampaignVehicleFundingRecord {
  return {
    campaignId: "campaign-1",
    vehicleAssetId: "vehicle-base",
    groupAssetIds: ["vehicle-base", "vehicle-alternate"],
    vehicleName: "Carro de fuga",
    canonicalEquipmentCost: 11,
    contributionPoints,
    ownerUserId: "owner-user",
    ownerCharacterId: "owner-character",
    role,
  };
}

function character(userId: string, id: string, assets: CharacterAsset[] = []) {
  return {
    id,
    userId,
    assets,
  } as CharacterDocument;
}

describe("campaign vehicle funding projection", () => {
  it("charges the owner share once for the full Alternate Vehicles group", () => {
    const projected = projectCampaignVehicleFunding(
      character("owner-user", "owner-character", [baseAsset, alternateAsset]),
      [funding("owner", 4)],
    );

    expect(projected.assets?.[0]?.campaignVehicleCostShare).toMatchObject({
      canonicalEquipmentCost: 11,
      contributionPoints: 4,
      groupAssetIds: ["vehicle-base", "vehicle-alternate"],
    });
    expect(calculateEquipmentPointBreakdown([], projected.assets).spent).toBe(
      4,
    );
    expect(stripProjectedCampaignAssets(projected.assets)).toEqual([
      baseAsset,
      alternateAsset,
    ]);
  });

  it("projects a teammate contribution as visible read-only Equipment cost", () => {
    const projected = projectCampaignVehicleFunding(
      character("contributor-user", "contributor-character"),
      [funding("contributor", 7)],
    );

    expect(projected.assets).toEqual([
      expect.objectContaining({
        id: "campaign-contribution:campaign-1:vehicle-base",
        pointCost: 7,
        campaignVehicleContribution: expect.objectContaining({
          vehicleAssetId: "vehicle-base",
          contributionPoints: 7,
        }),
      }),
    ]);
    expect(calculateEquipmentPointBreakdown([], projected.assets).spent).toBe(
      7,
    );
    expect(stripProjectedCampaignAssets(projected.assets)).toEqual([]);
  });
});
