import { describe, expect, it } from "vitest";
import { hasRemoteControlVehicleFeature } from "./vehicle-features";
import type { EquipmentVehicleProfile } from "./types";

const profile = (features?: readonly string[]): EquipmentVehicleProfile => ({
  kind: "vehicle",
  size: "medium",
  strength: 0,
  speed: [],
  defense: 0,
  toughness: 5,
  ...(features === undefined ? {} : { features }),
});

describe("remote control vehicle feature", () => {
  it("matches the canonical feature name after trimming and ignoring case", () => {
    expect(hasRemoteControlVehicleFeature(profile([" Remote Control "]))).toBe(
      true,
    );
    expect(hasRemoteControlVehicleFeature(profile(["remote control"]))).toBe(
      true,
    );
    expect(hasRemoteControlVehicleFeature(profile(["REMOTE CONTROL"]))).toBe(
      true,
    );
  });

  it("does not treat similar feature names as Remote Control", () => {
    expect(hasRemoteControlVehicleFeature(profile(["Remote Controls"]))).toBe(
      false,
    );
    expect(hasRemoteControlVehicleFeature(profile(["Remote"]))).toBe(false);
    expect(hasRemoteControlVehicleFeature(profile([""]))).toBe(false);
    expect(hasRemoteControlVehicleFeature(profile())).toBe(false);
  });
});
