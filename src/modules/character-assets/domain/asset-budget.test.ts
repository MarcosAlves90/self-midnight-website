import { describe, expect, it } from "vitest";

import type { AdvantageInstance } from "../../advantages/domain/types";
import {
  calculateEquipmentPointBreakdown,
  getCharacterAssetValidationViolations,
  type CharacterAsset,
} from "./asset-budget";

const equipment: CharacterAsset = {
  id: "equip-1",
  name: "Kit de investigação",
  kind: "equipment",
  pointCost: 6,
  descriptors: ["tecnologia"],
};

const device: CharacterAsset = {
  id: "device-1",
  name: "Exotraje",
  kind: "device",
  pointCost: 12,
  linkedPowerIds: ["power-1"],
};

function advantages(ranks: number): AdvantageInstance[] {
  return [{ id: "equipment-advantage", advantageId: "equipamento", ranks }];
}

describe("character asset budget", () => {
  it("converts Equipment ranks into five equipment points and excludes devices", () => {
    expect(
      calculateEquipmentPointBreakdown(advantages(2), [equipment, device]),
    ).toEqual({
      equipmentAdvantageRanks: 2,
      allowance: 10,
      spent: 6,
      remaining: 4,
    });
  });

  it("rejects duplicated asset ids and equipment links to powers", () => {
    const violations = getCharacterAssetValidationViolations(
      [
        equipment,
        { ...equipment, name: "Kit duplicado" },
        { ...equipment, id: "equip-2", linkedPowerIds: ["power-1"] },
      ],
      new Set(["power-1"]),
    );

    expect(violations).toEqual([
      expect.objectContaining({
        code: "asset.duplicate-id",
        path: "assets[1].id",
        severity: "error",
      }),
      expect.objectContaining({
        code: "asset.equipment-power-links",
        path: "assets[2].linkedPowerIds",
        severity: "error",
      }),
    ]);
  });

  it("requires a device to link an existing power and reports malformed costs", () => {
    const violations = getCharacterAssetValidationViolations(
      [
        { ...device, linkedPowerIds: ["missing-power"] },
        { ...equipment, id: "equip-2", pointCost: -1 },
      ],
      new Set(["power-1"]),
    );

    expect(violations).toEqual([
      expect.objectContaining({
        code: "asset.device-power-missing",
        path: "assets[0].linkedPowerIds[0]",
        severity: "not-evaluable",
      }),
      expect.objectContaining({
        code: "asset.point-cost-invalid",
        path: "assets[1].pointCost",
        severity: "error",
      }),
    ]);
  });
});
