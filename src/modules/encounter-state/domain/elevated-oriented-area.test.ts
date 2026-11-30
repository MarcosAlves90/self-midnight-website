import { expect, it } from "vitest";
import {
  hasConfirmedShapeableCoverage,
  isWithinConfirmedElevatedCone,
  isWithinConfirmedElevatedLine,
} from "./elevated-oriented-area";

const origin = { x: 0, y: 0, z: 12 };
const direction = { x: 1, y: 0 };
const target = (x: number, y: number, z: number) => ({ x, y, z });
const cone = (point: ReturnType<typeof target>, groundSurface = false) =>
  isWithinConfirmedElevatedCone({
    origin,
    direction,
    target: point,
    lengthFeet: 60,
    widthFeet: 60,
    groundSurface,
  });

it("checks cone heading, inclusive end cap and half-height above a level surface", () => {
  expect(cone(target(60, 0, 42), true)).toBe(true);
  expect(cone(target(60, 0, 43), true)).toBe(false);
  expect(cone(target(60, 0, 11), true)).toBe(false);
  expect(cone(target(60, 0, -18))).toBe(true);
  expect(cone(target(-1, 0, 12))).toBe(false);
  expect(cone(target(61, 0, 12))).toBe(false);
  expect(cone(target(30, 15, 12))).toBe(true);
  expect(cone(target(30, 15, 13))).toBe(false);
});

it("keeps line width independent from length and uses actual height and heading", () => {
  const line = (
    point: ReturnType<typeof target>,
    lengthFeet = 30,
    widthFeet?: number,
  ) =>
    isWithinConfirmedElevatedLine({
      origin,
      direction,
      target: point,
      lengthFeet,
      widthFeet,
    });
  expect(line(target(30, 0, 15))).toBe(true);
  expect(line(target(30, 0, 16), 60)).toBe(false);
  expect(line(target(30, 0, 16), 60, 12)).toBe(true);
  expect(line(target(-1, 0, 12))).toBe(false);
  expect(
    isWithinConfirmedElevatedLine({
      origin,
      direction: { x: 1, y: 1 },
      target: target(15, 15, 12),
      lengthFeet: 30,
    }),
  ).toBe(true);
});

it("requires four intersecting contiguous cubic feet for an average target, not one center cell", () => {
  const volumeCells = [0, 1, 2, 3].map((z) => target(0, 0, origin.z + z));
  const withOverlap = (occupiedCells: typeof volumeCells) =>
    hasConfirmedShapeableCoverage({
      origin,
      volumeCells,
      occupiedCells,
      minimumCubicFeet: 4,
    });
  expect(withOverlap(volumeCells)).toBe(true);
  expect(withOverlap([volumeCells[0], target(1, 0, 13)])).toBe(false);
  expect(() => withOverlap([volumeCells[0], volumeCells[0]])).toThrow(
    /repetidas/,
  );
  expect(() =>
    hasConfirmedShapeableCoverage({
      origin,
      volumeCells: [volumeCells[0], volumeCells[3]],
      occupiedCells: volumeCells,
      minimumCubicFeet: 4,
    }),
  ).toThrow(/face-connected/);
});
