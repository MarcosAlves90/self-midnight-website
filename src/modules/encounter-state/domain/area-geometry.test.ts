import { describe, expect, it } from "vitest";
import {
  BURST_AREA_RADIUS_FEET,
  RANGED_SHORT_FEET_PER_RANK,
  getBurstAreaDistanceFeet,
  getRangedShortRangeFeet,
  isValidEncounterPosition,
  isWithinDistance,
} from "./area-geometry";

describe("encounter area geometry", () => {
  it("uses the canonical Burst radius and ranged short distance", () => {
    expect(BURST_AREA_RADIUS_FEET).toBe(30);
    expect(RANGED_SHORT_FEET_PER_RANK).toBe(25);
    expect(getRangedShortRangeFeet(5)).toBe(125);
  });

  it("maps extra Area applications to canonical Burst distance ranks", () => {
    expect(getBurstAreaDistanceFeet(0)).toBe(30);
    expect(getBurstAreaDistanceFeet(1)).toBe(60);
    expect(getBurstAreaDistanceFeet(2)).toBe(120);
  });

  it("accepts only exact safe-integer positions", () => {
    expect(isValidEncounterPosition({ x: 0, y: -30 })).toBe(true);
    expect(isValidEncounterPosition({ x: Number.MAX_SAFE_INTEGER, y: 0 })).toBe(
      true,
    );
    expect(isValidEncounterPosition({ x: 0.5, y: 0 })).toBe(false);
    expect(isValidEncounterPosition({ x: Number.NaN, y: 0 })).toBe(false);
    expect(isValidEncounterPosition({ x: 0, y: 0, z: 1 })).toBe(false);
  });

  it("resolves inclusive Euclidean membership deterministically", () => {
    const origin = { x: 0, y: 0 };
    expect(
      isWithinDistance(origin, { x: 30, y: 0 }, BURST_AREA_RADIUS_FEET),
    ).toBe(true);
    expect(
      isWithinDistance(origin, { x: 21, y: 21 }, BURST_AREA_RADIUS_FEET),
    ).toBe(true);
    expect(
      isWithinDistance(origin, { x: 22, y: 22 }, BURST_AREA_RADIUS_FEET),
    ).toBe(false);
  });

  it("rejects invalid distance inputs", () => {
    expect(() => getBurstAreaDistanceFeet(-1)).toThrow(/distance/i);
    expect(() => getBurstAreaDistanceFeet(Number.MAX_SAFE_INTEGER)).toThrow(
      /distance/i,
    );
    expect(() => getRangedShortRangeFeet(Number.MAX_SAFE_INTEGER)).toThrow(
      /range/i,
    );
    expect(() => isWithinDistance({ x: 0, y: 0 }, { x: 0, y: 0 }, -1)).toThrow(
      /distance/i,
    );
  });
});
