import { describe, expect, it } from "vitest";
import type { CharacterAsset } from "./types";
import { getAlternateVehicleViolation } from "./alternate-vehicles";

function vehicle(
  id: string,
  pointCost: number,
  alternateVehicle?: CharacterAsset["alternateVehicle"],
): CharacterAsset {
  return {
    id,
    name: id,
    kind: "equipment",
    pointCost,
    ...(alternateVehicle === undefined ? {} : { alternateVehicle }),
    profile: {
      kind: "vehicle",
      size: "large",
      strength: 4,
      speed: [{ mode: "ground", effectId: "speed", rank: 6 }],
      defense: -1,
      toughness: 7,
    },
  };
}

describe("alternate vehicle equipment", () => {
  it("accepts an additional vehicle with the same or lower normal cost for one Equipment point", () => {
    const base = vehicle("car", 10);
    const equalCostAlternate = vehicle("motorcycle", 1, {
      baseVehicleAssetId: "car",
      fullPointCost: 10,
    });
    const lowerCostAlternate = vehicle("boat", 1, {
      baseVehicleAssetId: "car",
      fullPointCost: 8,
    });

    expect(
      getAlternateVehicleViolation(equalCostAlternate, [
        base,
        equalCostAlternate,
        lowerCostAlternate,
      ]),
    ).toBeUndefined();
    expect(
      getAlternateVehicleViolation(lowerCostAlternate, [
        base,
        equalCostAlternate,
        lowerCostAlternate,
      ]),
    ).toBeUndefined();
  });

  it("rejects an alternate whose full cost exceeds its base vehicle", () => {
    const base = vehicle("car", 10);
    const alternate = vehicle("jet", 1, {
      baseVehicleAssetId: "car",
      fullPointCost: 11,
    });

    expect(getAlternateVehicleViolation(alternate, [base, alternate])).toMatch(
      /custo|cost/i,
    );
  });

  it("requires one Equipment point and a non-alternate vehicle base", () => {
    const base = vehicle("car", 10);
    const alternate = vehicle("motorcycle", 2, {
      baseVehicleAssetId: "missing",
      fullPointCost: 5,
    });

    expect(getAlternateVehicleViolation(alternate, [base, alternate])).toMatch(
      /base|veículo|vehicle/i,
    );
    expect(getAlternateVehicleViolation(alternate, [base, alternate])).not.toBe(
      undefined,
    );
  });
});
