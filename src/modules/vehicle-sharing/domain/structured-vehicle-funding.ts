import { getAlternateVehicleGroup } from "@/modules/character-assets/domain/alternate-vehicles";
import { getStructuredVehicleFundingIssue } from "@/modules/character-assets/domain/vehicle-construction";
import type { CharacterAsset } from "@/modules/character-assets";
import type { CampaignVehicleRecord } from "./types";
import { calculateAlternateVehicleGroupEquipmentCost } from "./vehicle-cost-share";

export function isStructuredVehicleAsset(asset: CharacterAsset): boolean {
  return asset.kind === "equipment" && asset.profile?.kind === "vehicle" &&
    Object.hasOwn(asset.profile, "construction");
}

/** The registry, not a price supplied by a contributor, funds the stable
 * group. Reconcile authoritative owner data before updating or using it. */
export function assertCurrentStructuredVehicleFunding(
  assets: readonly CharacterAsset[], record: Pick<CampaignVehicleRecord, "assetId" | "groupAssetIds" | "equipmentCost" | "constructionPricingVersion">,
): void {
  const base = assets.find(({ id }) => id === record.assetId);
  const group = getAlternateVehicleGroup(assets, record.assetId);
  const candidates = group?.vehicles ?? assets.filter((asset) => record.groupAssetIds.includes(asset.id));
  const hasStructure = candidates.some(isStructuredVehicleAsset);
  if (record.constructionPricingVersion === undefined && !hasStructure) return;
  if (!base || base.kind !== "equipment" || base.profile?.kind !== "vehicle" || base.alternateVehicle ||
      !hasStructure || record.groupAssetIds.length !== candidates.length ||
      new Set(candidates.map(({ id }) => id)).size !== candidates.length ||
      candidates.some(({ id }) => !record.groupAssetIds.includes(id)) ||
      (!group && candidates.some((asset) => asset.id !== record.assetId)))
    throw new Error("O grupo estruturado mudou; regularize o veículo antes de operar ou alterar o rateio.");
  for (const asset of candidates) {
    const error = getStructuredVehicleFundingIssue(asset);
    if (error) throw new Error(error);
  }
  const alternateCosts = candidates.filter(({ id }) => id !== base.id)
    .map((asset) => asset.alternateVehicle?.fullPointCost ?? Number.NaN);
  if (calculateAlternateVehicleGroupEquipmentCost(base.pointCost, alternateCosts) !== record.equipmentCost)
    throw new Error("O custo do grupo mudou; regularize o registro antes de alterar o rateio.");
}
