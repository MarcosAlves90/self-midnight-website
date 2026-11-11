import { describe, expect, it } from "vitest";
import {
  calculateAlternateVehicleGroupEquipmentCost,
  validateVehicleCostShares,
} from "./vehicle-cost-share";

describe("vehicle Equipment cost sharing", () => {
  it("requires integer contributions to sum to the group's current Equipment cost", () => {
    const shares = [
      { userId: "alice", characterId: "a", equipmentPoints: 6 },
      { userId: "bob", characterId: "b", equipmentPoints: 3 },
    ];

    expect(validateVehicleCostShares(shares, 9, ["alice", "bob"])).toEqual({
      valid: true,
      total: 9,
    });
    expect(validateVehicleCostShares(shares, 10, ["alice", "bob"]).valid).toBe(
      false,
    );
    expect(
      validateVehicleCostShares(
        [{ ...shares[0], equipmentPoints: 6.5 }, shares[1]],
        9,
        ["alice", "bob"],
      ).valid,
    ).toBe(false);
  });

  it("uses full base cost plus one point for each eligible alternate", () => {
    expect(calculateAlternateVehicleGroupEquipmentCost(12, [12, 4, 1])).toBe(
      15,
    );
    expect(() => calculateAlternateVehicleGroupEquipmentCost(12, [13])).toThrow(
      /cost|base|alternate/i,
    );
  });
});
