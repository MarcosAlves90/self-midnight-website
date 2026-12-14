import type { CharacterAsset } from "@/modules/character-assets";
import { readCampaignEquipmentCostShare } from "@/modules/character-assets/domain/asset-budget";

export const ITEM_FILTERS = [
  ["all", "Todos os itens"],
  ["equipment", "Equipamentos gerais"],
  ["device", "Dispositivos"],
  ["vehicle", "Veículos"],
  ["headquarters", "Sedes"],
] as const;
export type InventoryItemFilter = typeof ITEM_FILTERS[number][0];
export type InventorySection = "overview" | "items" | "entities" | "workshop" | "scene";

export function readItemFilter(value: string): InventoryItemFilter {
  return ITEM_FILTERS.find(([key]) => key === value)?.[0] ?? "all";
}

const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR").trim();

export function browseInventoryItems(
  assets: readonly CharacterAsset[],
  powerNames: ReadonlyMap<string, string>,
  query: string,
  category: InventoryItemFilter,
) {
  const words = normalize(query).split(/\s+/u).filter(Boolean);
  return assets.filter((asset) => {
    const vehicle = asset.kind === "equipment" && asset.profile?.kind === "vehicle";
    const headquarters = asset.kind === "equipment" && asset.profile?.kind === "headquarters";
    const kind = asset.kind === "device" ? "device" : vehicle ? "vehicle" : headquarters ? "headquarters" : "equipment";
    if (category !== "all" && category !== kind) return false;
    if (!words.length) return true;
    const haystack = normalize([
      asset.name, asset.notes, ...(asset.descriptors ?? []),
      ...(asset.linkedPowerIds ?? []).map((id) => powerNames.get(id)),
      asset.kind === "device" ? "Dispositivos ligados a poderes" : "Equipamentos",
      vehicle ? "Veículo Veículos" : headquarters ? "Sede Sedes Quartel-general" : undefined,
    ].filter(Boolean).join(" "));
    return words.every((word) => haystack.includes(word));
  });
}


export interface InventoryCampaignCharge {
  kind: "base" | "member" | "contributor";
  points: number;
  canonicalPoints: number;
  baseName?: string;
}

/** Presentation of the existing projected ledger, not a new charge calculator. */
export function inventoryCampaignCharges(assets: readonly CharacterAsset[]) {
  const charges = new Map<string, InventoryCampaignCharge>();
  const bases = new Map<string, InventoryCampaignCharge>();
  for (const base of assets) {
    const share = readCampaignEquipmentCostShare(base);
    if (!share) continue;
    for (const id of share.groupAssetIds) charges.set(id, {
      kind: "member", points: 0, canonicalPoints: share.canonicalEquipmentCost, baseName: base.name,
    });
    bases.set(base.id, {
      kind: "base", points: share.contributionPoints, canonicalPoints: share.canonicalEquipmentCost, baseName: base.name,
    });
  }
  for (const [id, charge] of bases) charges.set(id, charge);

  for (const asset of assets) {
    const contribution = asset.campaignVehicleContribution;
    if (asset.kind !== "equipment" || !contribution ||
        !Number.isInteger(contribution.contributionPoints) || contribution.contributionPoints < 0) continue;
    charges.set(asset.id, { kind: "contributor", points: contribution.contributionPoints,
      canonicalPoints: contribution.canonicalEquipmentCost });
  }
  return charges;
}
