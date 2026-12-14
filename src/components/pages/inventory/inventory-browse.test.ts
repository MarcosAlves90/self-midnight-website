import { describe, expect, it } from "vitest";
import type { CharacterAsset } from "@/modules/character-assets";
import { browseInventoryItems, inventoryCampaignCharges, readItemFilter } from "./inventory-browse";

import { calculateEquipmentPointBreakdown } from "@/modules/character-assets/domain/asset-budget";

const items: readonly CharacterAsset[] = [
  { id: "kit", name: "Kit médico", kind: "equipment", pointCost: 2, notes: "Em Campo", descriptors: ["Socorro"] },
  { id: "car", name: "Furgão", kind: "equipment", pointCost: 4,
    profile: { kind: "vehicle", size: "medium", strength: 0, toughness: 5, defense: 0, speed: [] } },
  { id: "base", name: "Base Aérea", kind: "equipment", pointCost: 5,
    profile: { kind: "headquarters", size: "small", toughness: 6, features: [] } },
  { id: "device", name: "Dispositivo", kind: "device", pointCost: 3, linkedPowerIds: ["p1"] },
];
const powers = new Map([["p1", "Proteção sônica"]]);

describe("Inventory display-only facets", () => {
  it("finds distinct sheets' asset categories without changing type, storage or order", () => {
    const before = JSON.stringify(items);
    for (const [filter, id] of [["equipment", "kit"], ["vehicle", "car"],
      ["headquarters", "base"], ["device", "device"]] as const) {
      expect(browseInventoryItems(items, powers, "", filter).map((asset) => asset.id)).toEqual([id]);
    }
    expect(browseInventoryItems(items, powers, " ", "all")).toEqual(items);
    expect(JSON.stringify(items)).toBe(before);
    expect(readItemFilter("projects")).toBe("all");
  });
  it("intersects category and normalized multiword query against the same rows", () => {
    expect(browseInventoryItems(items, powers, "medico   SOCORRO ", "equipment")).toEqual([items[0]]);
    expect(browseInventoryItems(items, powers, "equipamentos furgão", "vehicle")).toEqual([items[1]]);
    expect(browseInventoryItems(items, powers, "sede aerea", "headquarters")).toEqual([items[2]]);
    expect(browseInventoryItems(items, powers, "protecao sonica", "device")).toEqual([items[3]]);
    expect(browseInventoryItems(items, powers, "furgao", "device")).toEqual([]);
  });
});

it("shows the recorded funding charge on the base, zero on its alternate, and the contributor share", () => {
  const share = { campaignId: "fixture", vehicleAssetId: "base", groupAssetIds: ["base", "alt"],
    canonicalEquipmentCost: 11, contributionPoints: 4 };
  const funded: CharacterAsset[] = [
    { id: "base", name: "Grupo da Aurora", kind: "equipment", pointCost: 10, campaignVehicleCostShare: share },
    { id: "alt", name: "Opção fictícia", kind: "equipment", pointCost: 1,
      alternateVehicle: { baseVehicleAssetId: "base", fullPointCost: 10 } },
    { id: "contribution", name: "Cota fictícia", kind: "equipment", pointCost: 3,
      campaignVehicleContribution: { ...share, campaignId: "other-fixture", contributionPoints: 3 } },
  ];
  const charges = inventoryCampaignCharges(funded);
  expect(charges.get("base")).toMatchObject({ kind: "base", points: 4, canonicalPoints: 11 });
  expect(charges.get("alt")).toMatchObject({ kind: "member", points: 0, baseName: "Grupo da Aurora" });
  expect(charges.get("contribution")).toMatchObject({ kind: "contributor", points: 3, canonicalPoints: 11 });
  expect(calculateEquipmentPointBreakdown([], funded).spent)
    .toBe([...charges.values()].reduce((sum, entry) => sum + entry.points, 0));
});
