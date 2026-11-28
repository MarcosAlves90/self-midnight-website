import { describe, expect, it } from "vitest";
import { isWithinElevatedArea, parseNullifyAreaElevation } from "./elevated-nullify-cylinder";

describe("elevated Area in three dimensions", () => {
  const origin = { x: 0, y: 0 };
  const point = { x: 12, y: 0 };
  it("includes the spherical boundary but rejects an elevation just past it", () => {
    expect(isWithinElevatedArea("cloud", origin, 0, point, 9, 15)).toBe(true);
    expect(isWithinElevatedArea("cloud", origin, 0, point, 10, 15)).toBe(false);
    expect(isWithinElevatedArea("burst", origin, 0, { x: 24, y: 0 }, 18, 30)).toBe(true);
  });
  it("clips a ground sphere below its origin without changing its radius", () => {
    expect(isWithinElevatedArea("cloud", origin, 10, point, 1, 15, false)).toBe(true);
    expect(isWithinElevatedArea("cloud", origin, 10, point, 1, 15, true)).toBe(false);
    expect(isWithinElevatedArea("cloud", origin, 10, point, 10, 15, true)).toBe(true);
  });
  it("keeps the Cylinder schema and requires a deliberate ground decision for spheres", () => {
    const input = { mode: "elevated-v1", expectedVersion: 2, actorZ: -2, originZ: -3, targets: [] };
    expect(parseNullifyAreaElevation("cylinder", input)).toEqual(input);
    expect(() => parseNullifyAreaElevation("burst", input)).toThrow();
    expect(parseNullifyAreaElevation("burst", { ...input, groundSurface: false })).toMatchObject({ groundSurface: false, actorZ: -2 });
    expect(() => parseNullifyAreaElevation("cloud", { ...input, groundSurface: true, originZ: NaN })).toThrow();
    expect(() => parseNullifyAreaElevation("cylinder", { ...input, groundSurface: true })).toThrow();
  });
});
