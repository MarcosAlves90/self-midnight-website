import { describe, expect, it } from "vitest";
import {
  BURST_AREA_RADIUS_FEET,
  CLOUD_AREA_RADIUS_FEET,
  LINE_AREA_WIDTH_FEET,
  RANGED_SHORT_FEET_PER_RANK,
  getBurstAreaDistanceFeet,
  getConeAreaDistanceFeet,
  getCylinderAreaDistanceFeet,
  getCloudAreaDistanceFeet,
  getCloudAreaDistanceRank,
  getLineAreaWidthFeet,
  getLineAreaLengthFeet,
  getRangedShortRangeFeet,
  isLineOfEffectBlocked,
  isValidEncounterPosition,
  isWithinShapeableArea,
  isWithinConeArea,
  isWithinCylinderArea,
  isWithinCloudArea,
  isWithinLineArea,
  isWithinDistance,
  validateShapeableArea,
} from "./area-geometry";
import type { EncounterLineOfEffectBlocker } from "./types";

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

  it("maps extra Area applications to canonical planar Cone dimensions", () => {
    expect(getConeAreaDistanceFeet(0)).toBe(60);
    expect(getConeAreaDistanceFeet(1)).toBe(120);
    expect(getConeAreaDistanceFeet(2)).toBe(240);
    expect(() => getConeAreaDistanceFeet(-1)).toThrow(/Cone|distance/i);
    expect(() => getConeAreaDistanceFeet(Number.MAX_SAFE_INTEGER)).toThrow(
      /Cone|distance/i,
    );
  });

  it("maps extra Area applications to canonical planar Cylinder radius", () => {
    expect(getCylinderAreaDistanceFeet(0)).toBe(30);
    expect(getCylinderAreaDistanceFeet(1)).toBe(60);
    expect(getCylinderAreaDistanceFeet(2)).toBe(120);
    expect(() => getCylinderAreaDistanceFeet(-1)).toThrow(/Cylinder|distance/i);
    expect(() => getCylinderAreaDistanceFeet(Number.MAX_SAFE_INTEGER)).toThrow(
      /Cylinder|distance/i,
    );
  });

  it("maps Cloud Area applications to the canonical 15-foot radius and rank -1", () => {
    expect(CLOUD_AREA_RADIUS_FEET).toBe(15);
    expect(getCloudAreaDistanceRank(1)).toBe(-1);
    expect(getCloudAreaDistanceRank(2)).toBe(0);
    expect(getCloudAreaDistanceRank(3)).toBe(1);
    expect(getCloudAreaDistanceFeet(1)).toBe(15);
    expect(getCloudAreaDistanceFeet(2)).toBe(30);
    expect(getCloudAreaDistanceFeet(3)).toBe(60);
    expect(() => getCloudAreaDistanceFeet(0)).toThrow(/Cloud|Area/i);
    expect(() => getCloudAreaDistanceFeet(Number.MAX_SAFE_INTEGER)).toThrow(
      /Cloud|Area/i,
    );
  });

  it("maps separately purchased Line width ranks to canonical widths", () => {
    expect(getLineAreaWidthFeet(0)).toBe(6);
    expect(getLineAreaWidthFeet(1)).toBe(12);
    expect(getLineAreaWidthFeet(2)).toBe(24);
    expect(() => getLineAreaWidthFeet(-1)).toThrow(/width/i);
    expect(() => getLineAreaWidthFeet(Number.MAX_SAFE_INTEGER)).toThrow(
      /width/i,
    );
  });

  it("resolves finite canonical Line membership with inclusive boundaries", () => {
    const origin = { x: 0, y: 0 };
    const direction = { x: 1, y: 0 };

    expect(LINE_AREA_WIDTH_FEET).toBe(6);
    expect(getLineAreaLengthFeet(0)).toBe(30);
    expect(getLineAreaLengthFeet(1)).toBe(60);
    expect(isWithinLineArea(origin, direction, { x: 0, y: 0 }, 30)).toBe(true);
    expect(isWithinLineArea(origin, direction, { x: 30, y: 3 }, 30)).toBe(true);
    expect(isWithinLineArea(origin, direction, { x: 30, y: 4 }, 30)).toBe(
      false,
    );
    expect(isWithinLineArea(origin, direction, { x: 31, y: 0 }, 30)).toBe(
      false,
    );
    expect(isWithinLineArea(origin, direction, { x: -1, y: 0 }, 30)).toBe(
      false,
    );
  });

  it("supports diagonal directions and safe integer coordinates without rounding", () => {
    expect(
      isWithinLineArea({ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 21, y: 21 }, 30),
    ).toBe(true);
    expect(
      isWithinLineArea({ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 22, y: 22 }, 30),
    ).toBe(false);
    expect(
      isWithinLineArea(
        { x: Number.MAX_SAFE_INTEGER - 30, y: 0 },
        { x: 1, y: 0 },
        { x: Number.MAX_SAFE_INTEGER, y: 0 },
        30,
      ),
    ).toBe(true);
  });

  it("resolves a closed planar Cone with linearly expanding width", () => {
    const origin = { x: 0, y: 0 };
    const direction = { x: 1, y: 0 };

    expect(isWithinConeArea(origin, direction, origin, 60, 60)).toBe(true);
    expect(isWithinConeArea(origin, direction, { x: 30, y: 15 }, 60, 60)).toBe(
      true,
    );
    expect(isWithinConeArea(origin, direction, { x: 30, y: 16 }, 60, 60)).toBe(
      false,
    );
    expect(isWithinConeArea(origin, direction, { x: 60, y: 30 }, 60, 60)).toBe(
      true,
    );
    expect(isWithinConeArea(origin, direction, { x: 60, y: 31 }, 60, 60)).toBe(
      false,
    );
    expect(isWithinConeArea(origin, direction, { x: -1, y: 0 }, 60, 60)).toBe(
      false,
    );
    expect(isWithinConeArea(origin, direction, { x: 61, y: 0 }, 60, 60)).toBe(
      false,
    );
  });

  it("keeps planar Cone membership exact for diagonal directions", () => {
    expect(
      isWithinConeArea(
        { x: 0, y: 0 },
        { x: 2, y: 1 },
        { x: 40, y: 20 },
        60,
        60,
      ),
    ).toBe(true);
    expect(
      isWithinConeArea(
        { x: 0, y: 0 },
        { x: 2, y: 1 },
        { x: 20, y: 41 },
        60,
        60,
      ),
    ).toBe(false);
  });

  it("resolves a closed planar Cylinder disk with inclusive boundaries", () => {
    const origin = { x: 0, y: 0 };

    expect(isWithinCylinderArea(origin, origin, 30)).toBe(true);
    expect(isWithinCylinderArea(origin, { x: 30, y: 0 }, 30)).toBe(true);
    expect(isWithinCylinderArea(origin, { x: 21, y: 21 }, 30)).toBe(true);
    expect(isWithinCylinderArea(origin, { x: 22, y: 22 }, 30)).toBe(false);
    expect(isWithinCylinderArea(origin, { x: 31, y: 0 }, 30)).toBe(false);
    expect(isWithinCylinderArea(origin, { x: -30, y: 0 }, 30)).toBe(true);
  });

  it("keeps planar Cylinder membership exact for safe integer coordinates", () => {
    expect(
      isWithinCylinderArea(
        { x: Number.MAX_SAFE_INTEGER - 30, y: 0 },
        { x: Number.MAX_SAFE_INTEGER, y: 0 },
        30,
      ),
    ).toBe(true);
    expect(() =>
      isWithinCylinderArea({ x: 0, y: 0 }, { x: 1, y: 0 }, -1),
    ).toThrow(/radius|distance/i);
    expect(() =>
      isWithinCylinderArea({ x: 0, y: 0 }, { x: 1, y: 0 }, Number.NaN),
    ).toThrow(/radius|distance/i);
    expect(() =>
      isWithinCylinderArea({ x: 0.5, y: 0 }, { x: 1, y: 0 }, 30),
    ).toThrow(/position|coordinate/i);
  });

  it("resolves a closed planar Cloud disk with canonical boundaries", () => {
    const origin = { x: 0, y: 0 };

    expect(isWithinCloudArea(origin, origin, 15)).toBe(true);
    expect(isWithinCloudArea(origin, { x: 15, y: 0 }, 15)).toBe(true);
    expect(isWithinCloudArea(origin, { x: 10, y: 10 }, 15)).toBe(true);
    expect(isWithinCloudArea(origin, { x: 11, y: 12 }, 15)).toBe(false);
    expect(isWithinCloudArea(origin, { x: 16, y: 0 }, 15)).toBe(false);
    expect(
      isWithinCloudArea(
        { x: Number.MAX_SAFE_INTEGER - 15, y: 0 },
        { x: Number.MAX_SAFE_INTEGER, y: 0 },
        15,
      ),
    ).toBe(true);
    expect(() => isWithinCloudArea({ x: 0, y: 0 }, { x: 1, y: 0 }, -1)).toThrow(
      /Cloud|radius/i,
    );
  });

  it("rejects invalid or zero Line directions and dimensions", () => {
    expect(() =>
      isWithinLineArea({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }, 30),
    ).toThrow(/direction/i);
    expect(() =>
      isWithinLineArea({ x: 0.5, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 0 }, 30),
    ).toThrow(/position|coordinate/i);
    expect(() =>
      isWithinLineArea({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 0 }, -1),
    ).toThrow(/length|distance/i);
  });

  it("rejects invalid planar Cone directions and dimensions", () => {
    expect(() =>
      isWithinConeArea({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }, 60, 60),
    ).toThrow(/direction/i);
    expect(() =>
      isWithinConeArea({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 0 }, -1, 60),
    ).toThrow(/length|distance/i);
    expect(() =>
      isWithinConeArea({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 0 }, 60, 0),
    ).toThrow(/width/i);
    expect(() =>
      isWithinConeArea(
        { x: Number.MAX_SAFE_INTEGER, y: 0 },
        { x: 1, y: 0 },
        { x: Number.MAX_SAFE_INTEGER, y: 0 },
        60,
        60,
      ),
    ).not.toThrow();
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

  it("resolves closed line-of-effect blocker intersections", () => {
    const wall: EncounterLineOfEffectBlocker = {
      id: "wall",
      start: { x: 15, y: -10 },
      end: { x: 15, y: 10 },
    };

    expect(isLineOfEffectBlocked({ x: 0, y: 0 }, { x: 30, y: 0 }, [wall])).toBe(
      true,
    );
    expect(isLineOfEffectBlocked({ x: 0, y: 0 }, { x: 0, y: 30 }, [wall])).toBe(
      false,
    );
    expect(
      isLineOfEffectBlocked({ x: 0, y: 0 }, { x: 15, y: 0 }, [
        { id: "endpoint", start: { x: 15, y: 0 }, end: { x: 15, y: 5 } },
      ]),
    ).toBe(true);
    expect(
      isLineOfEffectBlocked({ x: 0, y: 0 }, { x: 30, y: 0 }, [
        { id: "collinear", start: { x: 10, y: 0 }, end: { x: 20, y: 0 } },
      ]),
    ).toBe(true);
    expect(isLineOfEffectBlocked({ x: 0, y: 0 }, { x: 30, y: 0 })).toBe(false);
  });

  it("rejects malformed or degenerate line-of-effect blockers", () => {
    expect(() =>
      isLineOfEffectBlocked({ x: 0, y: 0 }, { x: 30, y: 0 }, [
        {
          id: "degenerate",
          start: { x: 10, y: 0 },
          end: { x: 10, y: 0 },
        },
      ]),
    ).toThrow(/blocker|segment/i);
    expect(() =>
      isLineOfEffectBlocked({ x: 0, y: 0 }, { x: 30, y: 0 }, [
        { id: "invalid", start: { x: 0.5, y: 0 }, end: { x: 1, y: 1 } },
      ]),
    ).toThrow(/position|coordinate|blocker/i);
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

  it("resolves Shapeable membership from contiguous unit cubic cells at ground level", () => {
    const origin = { x: 10, y: 20 };
    const cells = [
      { x: 10, y: 20, z: 0 },
      { x: 11, y: 20, z: 0 },
      { x: 11, y: 20, z: 1 },
    ];

    expect(isWithinShapeableArea(origin, { x: 10, y: 20 }, cells)).toBe(true);
    expect(isWithinShapeableArea(origin, { x: 11, y: 20 }, cells)).toBe(true);
    expect(isWithinShapeableArea(origin, { x: 12, y: 20 }, cells)).toBe(false);
  });

  it("rejects Shapeable cells that are duplicated, disconnected, unanchored, or over capacity", () => {
    const origin = { x: 0, y: 0 };
    const anchor = { x: 0, y: 0, z: 0 };

    expect(() =>
      validateShapeableArea(origin, [anchor, { x: 2, y: 0, z: 0 }]),
    ).toThrow(/connected|contiguous/i);
    expect(() =>
      validateShapeableArea(origin, [anchor, { x: 0, y: 0, z: 0 }]),
    ).toThrow(/unique|duplicate/i);
    expect(() => validateShapeableArea({ x: 5, y: 5 }, [anchor])).toThrow(
      /anchor|origin/i,
    );
    expect(() =>
      validateShapeableArea(
        origin,
        Array.from({ length: 31 }, (_, x) => ({ x, y: 0, z: 0 })),
      ),
    ).toThrow(/30|volume|capacity/i);
  });
});
