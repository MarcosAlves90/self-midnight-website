import { describe, expect, it } from "vitest";
import { getCharacterAssetOperationalProfileViolations } from "./asset-budget";
import { deriveCanonicalAssetPrice } from "./canonical-asset-pricing";
import { hasRemoteControlVehicleFeature } from "./vehicle-features";
import { getEffectiveVehicleMovements, getStructuredVehicleFundingIssue,
  previewLegacyVehicleConstruction, quoteVehicleConstruction } from "./vehicle-construction";
import type { CharacterAsset, EquipmentVehicleProfile } from "./types";

const boat: EquipmentVehicleProfile = {
  kind: "vehicle", size: "medium", strength: 0, toughness: 5, defense: 0,
  speed: [{ mode: "ground", effectId: "velocidade", rank: 5 }, { mode: "water", effectId: "natacao", rank: 4 },
    { mode: "air", effectId: "voo", rank: 3 }],
  construction: { version: 1, movementBilling: "alternate", features: [] },
};
const vehicle = (profile: EquipmentVehicleProfile, pointCost: number): CharacterAsset => ({
  id: "fictional-vehicle", kind: "equipment", name: "Veículo de teste", profile, pointCost,
});

describe("structured vehicle cost and movement, Handbook pp. 221–223", () => {
  it("charges the largest movement effect once and projects effective water speed separately", () => {
    expect(quoteVehicleConstruction(boat)).toMatchObject({ status: "priced", points: 8, movements: [
      { mode: "ground", fullPoints: 5, chargedPoints: 1, effectiveRank: 5 },
      { mode: "water", fullPoints: 4, chargedPoints: 1, effectiveRank: 2 },
      { mode: "air", fullPoints: 6, chargedPoints: 6, effectiveRank: 3 },
    ] });
    expect(getEffectiveVehicleMovements(boat)).toContainEqual({ mode: "water", effectId: "natacao", rank: 2 });
    const independent = { ...boat, construction: { ...boat.construction!, movementBilling: "independent" as const } };
    expect(quoteVehicleConstruction(independent)).toMatchObject({ status: "priced", points: 15 });
  });

  it("matches the printed Medium motorcycle arithmetic without replacing the official examples", () => {
    const model: EquipmentVehicleProfile = { ...boat, strength: 1, toughness: 8,
      speed: [{ mode: "ground", effectId: "velocidade", rank: 6 }] };
    expect(quoteVehicleConstruction(model)).toMatchObject({ status: "priced", points: 10, toughness: 3, strength: 1 });
    const large = { ...model, size: "large" as const, defense: 0, strength: 4, toughness: 7 };
    expect(quoteVehicleConstruction(large)).toMatchObject({ status: "priced", points: 8, size: 1, defense: 1 });
    expect(quoteVehicleConstruction({ ...large, defense: -2 })).toEqual({ status: "unsupported", reason: "defense" });
    expect(quoteVehicleConstruction({ ...large, defense: 1 })).toEqual({ status: "unsupported", reason: "defense" });
  });

  it("uses verified optional features and never turns descriptive text into a structured switch", () => {
    expect(hasRemoteControlVehicleFeature({ ...boat, features: ["Remote Control"] })).toBe(false);
    const equipped: EquipmentVehicleProfile = { ...boat, construction: {
      ...boat.construction!, features: [{ id: "remote-control", rank: 1 }, { id: "alarm", rank: 2 }],
    } };
    expect(hasRemoteControlVehicleFeature(equipped)).toBe(true);
    expect(quoteVehicleConstruction(equipped)).toMatchObject({ status: "priced", points: 11, features: [
      { id: "remote-control", points: 1, resolution: "automatic" },
      { id: "alarm", points: 2, resolution: "assisted" },
    ] });
    expect(quoteVehicleConstruction({ ...equipped,
      construction: { ...equipped.construction!, features: [{ id: "remote-control", rank: 2 }] },
    })).toEqual({ status: "unsupported", reason: "feature" });
  });

  it("keeps mismatched manual costs and unsupported effects out of the certified path", () => {
    expect(getStructuredVehicleFundingIssue(vehicle(boat, 7))).toMatch(/não coincide/);
    expect(getCharacterAssetOperationalProfileViolations(vehicle(boat, 7), "asset")).toContainEqual(
      expect.objectContaining({ code: "asset.vehicle-construction-cost" }));
    expect(deriveCanonicalAssetPrice(vehicle(boat, 7), { assets: [], powers: [] })).toMatchObject({
      status: "derived", source: "vehicle-construction", points: 8,
    });
    const unsafe = { ...boat, speed: [{ mode: "water" as const, effectId: "voo", rank: 3 }] };
    expect(quoteVehicleConstruction(unsafe)).toEqual({ status: "unsupported", reason: "movement" });
    expect(getEffectiveVehicleMovements(unsafe)).toEqual([]);
    expect(quoteVehicleConstruction({ ...boat, mountedAfflictionRank: 2 })).toEqual({ status: "unsupported", reason: "mounted-power" });
    expect(quoteVehicleConstruction({ ...boat, speed: [boat.speed[0]], mountedAfflictionRank: 2 }))
      .toMatchObject({ status: "priced", specialEffectPoints: 2, points: 7 });
  });

  it("keeps alternate membership against the audited full cost and preserves untouched legacy snapshots", () => {
    const candidate = { ...vehicle(boat, 1), alternateVehicle: { baseVehicleAssetId: "base", fullPointCost: 8 } };
    expect(getStructuredVehicleFundingIssue(candidate)).toBeUndefined();
    expect(deriveCanonicalAssetPrice(candidate, { assets: [], powers: [] })).toMatchObject({
      status: "derived", points: 1, fullVehiclePoints: 8,
    });
    expect(getStructuredVehicleFundingIssue({ ...candidate, alternateVehicle: { ...candidate.alternateVehicle, fullPointCost: 7 } })).toMatch(/não coincide/);
    const { construction: _structured, ...legacy } = boat;
    const original = { ...legacy, speed: [{ mode: "water" as const, effectId: "Swimming", rank: 2 }],
      features: ["Remote Control", "Born in Water campaign note"] };
    const source = vehicle(original, 3);
    const before = structuredClone(source);
    const migrated = previewLegacyVehicleConstruction(source);
    expect(migrated).toMatchObject({ beforePoints: 3, quote: { status: "priced", points: 5 },
      profile: { speed: [{ mode: "water", effectId: "natacao", rank: 4 }], features: ["Born in Water campaign note"] } });
    expect(getEffectiveVehicleMovements(original)[0].rank).toBe(2);
    expect(source).toEqual(before);
  });
});
