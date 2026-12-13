import { describe, expect, it } from "vitest";

import {
  calculateEquipmentPointBreakdown,
  getCharacterAssetValidationViolations,
  getHeadquartersSizeEquipmentCost,
  getVehicleSizeBaseline,
  type CharacterAsset,
} from "./asset-budget";
import {
  getSessionEquipmentPreset,
  SESSION_EQUIPMENT_IDS,
  SESSION_EQUIPMENT_PRESETS,
} from "./session-equipment";

describe("Chapter 7 audit baseline", () => {
  it("Q01: five Equipment ranks budget 25 EP; an unrelated Device is not charged EP", () => {
    const gear: CharacterAsset = { id: "asset-general", name: "Synthetic field kit", kind: "equipment", pointCost: 17 };
    const device: CharacterAsset = { id: "asset-device", name: "Synthetic device", kind: "device",
      pointCost: 5, linkedPowerIds: ["fictional-power-1"] };
    expect(calculateEquipmentPointBreakdown(
      [{ id: "equipment", advantageId: "equipamento", ranks: 5 }], [gear, device],
    )).toEqual({ equipmentAdvantageRanks: 5, allowance: 25, spent: 17, remaining: 8 });
  });

  it("Q02: validates a linked Device but does not certify its declared PP as a derived price", () => {
    const device: CharacterAsset = { id: "asset-device", name: "Synthetic device", kind: "device",
      pointCost: 5, linkedPowerIds: ["fictional-power-1"] };
    expect(getCharacterAssetValidationViolations([device], new Set(["fictional-power-1"]))).toEqual([]);
    // The validator receives IDs, not priced powers; it cannot establish 5 vs 12.
    expect(getCharacterAssetValidationViolations([{ ...device, pointCost: 12 }],
      new Set(["fictional-power-1"]))).toEqual([]);
    expect(getCharacterAssetValidationViolations([device], new Set())).not.toEqual([]);
  });

  it("Q06–08: accepts exactly the three explicitly recognized game presets", () => {
    expect(SESSION_EQUIPMENT_IDS).toEqual(["light-pistol", "leather", "chain-mail"]);
    for (const id of SESSION_EQUIPMENT_IDS) {
      const { label: name, pointCost, profile } = SESSION_EQUIPMENT_PRESETS[id];
      const fixture: CharacterAsset = { id: "synthetic-" + id, name, kind: "equipment", pointCost, profile };
      expect(getSessionEquipmentPreset(fixture)).toBe(id);
      expect(getSessionEquipmentPreset({ ...fixture, pointCost: pointCost + 1 })).toBeUndefined();
      const detyped = { ...profile, sessionPreset: undefined };
      expect(getSessionEquipmentPreset({ ...fixture, profile: detyped })).toBeUndefined();
    }
  });

  it("Q15/Q17: records vehicle and HQ bases without inferring new operational capabilities", () => {
    expect(getVehicleSizeBaseline("medium")).toMatchObject({ strength: 0, toughness: 5 });
    expect(getHeadquartersSizeEquipmentCost("small")).toBe(0);
    expect(getHeadquartersSizeEquipmentCost("large")).toBe(2);
  });
});
