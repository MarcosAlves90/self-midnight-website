import { describe, expect, it } from "vitest";

import type { AdvantageInstance } from "../../advantages/domain/types";
import {
  calculateEquipmentPointBreakdown,
  getHeadquartersSizeEquipmentCost,
  getVehicleSizeBaseline,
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

const weaponProfile = {
  kind: "weapon",
  category: "melee",
  effect: {
    effectId: "damage",
    rank: 3,
    descriptors: ["cortante"],
    strengthBased: true,
  },
  criticalRange: 19,
} as const;

const armorProfile = {
  kind: "armor",
  category: "modern",
  protectionRank: 4,
  limitedTo: "balístico",
} as const;

const vehicleProfile = {
  kind: "vehicle",
  size: "large",
  strength: 5,
  speed: [
    { mode: "ground", effectId: "speed", rank: 6 },
    { mode: "air", effectId: "flight", rank: 4 },
  ],
  defense: 0,
  toughness: 8,
  features: ["sistema de navegação"],
} as const;

const headquartersProfile = {
  kind: "headquarters",
  size: "large",
  toughness: 8,
  features: ["laboratório", "sistema de segurança"],
} as const;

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

  it("accepts explicit weapon and armor profiles without applying combat rules", () => {
    const violations = getCharacterAssetValidationViolations(
      [
        { ...equipment, profile: weaponProfile },
        { ...equipment, id: "armor-1", name: "Colete", profile: armorProfile },
      ] as unknown as CharacterAsset[],
      new Set(),
    );

    expect(violations).toEqual([]);
  });

  it("exposes the book's vehicle baselines by size", () => {
    expect(getVehicleSizeBaseline("medium")).toEqual({
      strength: 0,
      toughness: 5,
      defense: 0,
    });
    expect(getVehicleSizeBaseline("awesome")).toEqual({
      strength: 20,
      toughness: 15,
      defense: -12,
    });
  });

  it("accepts a reduced vehicle profile with explicit movement modes", () => {
    const violations = getCharacterAssetValidationViolations(
      [
        { ...equipment, profile: vehicleProfile },
      ] as unknown as CharacterAsset[],
      new Set(),
    );

    expect(violations).toEqual([]);
  });

  it("accepts a manually configured passenger capacity and rejects invalid values", () => {
    const valid = getCharacterAssetValidationViolations(
      [
        {
          ...equipment,
          profile: { ...vehicleProfile, passengerCapacity: 0 },
        },
      ] as unknown as CharacterAsset[],
      new Set(),
    );
    expect(valid).toEqual([]);

    for (const passengerCapacity of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      const violations = getCharacterAssetValidationViolations(
        [
          {
            ...equipment,
            profile: { ...vehicleProfile, passengerCapacity },
          },
        ] as unknown as CharacterAsset[],
        new Set(),
      );
      expect(violations).toContainEqual(
        expect.objectContaining({
          code: "asset.vehicle-passenger-capacity-invalid",
          path: "assets[0].profile.passengerCapacity",
          severity: "error",
        }),
      );
    }
  });

  it("exposes the book's headquarters size costs", () => {
    expect(getHeadquartersSizeEquipmentCost("miniscule")).toBe(-4);
    expect(getHeadquartersSizeEquipmentCost("small")).toBe(0);
    expect(getHeadquartersSizeEquipmentCost("awesome")).toBe(6);
  });

  it("accepts a reduced headquarters profile with explicit features", () => {
    const violations = getCharacterAssetValidationViolations(
      [
        { ...equipment, profile: headquartersProfile },
      ] as unknown as CharacterAsset[],
      new Set(),
    );

    expect(violations).toEqual([]);
  });

  it("rejects a device profile and malformed weapon/armor profiles", () => {
    const violations = getCharacterAssetValidationViolations(
      [
        { ...device, profile: weaponProfile },
        {
          ...equipment,
          id: "weapon-invalid",
          profile: {
            kind: "weapon",
            category: "unknown",
            effect: { effectId: "", rank: -1 },
            criticalRange: 21,
          },
        },
        {
          ...equipment,
          id: "armor-invalid",
          profile: {
            kind: "armor",
            category: "shield",
            impervious: true,
          },
        },
      ] as unknown as CharacterAsset[],
      new Set(),
    );

    expect(violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "asset.device-operational-profile",
          path: "assets[0].profile",
        }),
        expect.objectContaining({
          code: "asset.weapon-category-invalid",
          path: "assets[1].profile.category",
        }),
        expect.objectContaining({
          code: "asset.weapon-effect-invalid",
          path: "assets[1].profile.effect.effectId",
        }),
        expect.objectContaining({
          code: "asset.weapon-critical-invalid",
          path: "assets[1].profile.criticalRange",
        }),
        expect.objectContaining({
          code: "asset.armor-capability-missing",
          path: "assets[2].profile",
        }),
        expect.objectContaining({
          code: "asset.armor-impervious-without-protection",
          path: "assets[2].profile.impervious",
        }),
      ]),
    );
  });

  it("rejects vehicle values below size bases and duplicate movement modes", () => {
    const violations = getCharacterAssetValidationViolations(
      [
        {
          ...equipment,
          profile: {
            kind: "vehicle",
            size: "large",
            strength: 3,
            speed: [
              { mode: "ground", effectId: "speed", rank: 6 },
              { mode: "ground", effectId: "speed", rank: 7 },
            ],
            defense: -2,
            toughness: 6,
          },
        },
      ] as unknown as CharacterAsset[],
      new Set(),
    );

    expect(violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "asset.vehicle-strength-below-base",
          path: "assets[0].profile.strength",
        }),
        expect.objectContaining({
          code: "asset.vehicle-speed-invalid",
          path: "assets[0].profile.speed",
        }),
        expect.objectContaining({
          code: "asset.vehicle-defense-below-base",
          path: "assets[0].profile.defense",
        }),
        expect.objectContaining({
          code: "asset.vehicle-toughness-below-base",
          path: "assets[0].profile.toughness",
        }),
      ]),
    );
  });

  it("rejects malformed headquarters values and duplicated features", () => {
    const violations = getCharacterAssetValidationViolations(
      [
        {
          ...equipment,
          profile: {
            kind: "headquarters",
            size: "unknown",
            toughness: 7,
            features: ["laboratório", " laboratório "],
          },
        },
      ] as unknown as CharacterAsset[],
      new Set(),
    );

    expect(violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "asset.headquarters-size-invalid",
          path: "assets[0].profile.size",
        }),
        expect.objectContaining({
          code: "asset.headquarters-toughness-invalid",
          path: "assets[0].profile.toughness",
        }),
        expect.objectContaining({
          code: "asset.headquarters-features-invalid",
          path: "assets[0].profile.features",
        }),
      ]),
    );
  });
});
