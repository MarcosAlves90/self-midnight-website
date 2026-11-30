import { expect, it } from "vitest";
import { assertBasicMoveObjectCapacity, assertBasicTransformCapacity, getCreatedObjectCapacity } from "./object-effect-capacity";

it("creates a stationary object's maximum volume and effect Toughness without a material lookup", () => {
  expect(getCreatedObjectCapacity(6, 6)).toEqual({ volumeRank: 6, massRank: 6, toughness: 6 });
  expect(getCreatedObjectCapacity(6, -2)).toEqual({ volumeRank: -2, massRank: -2, toughness: 6 });
  expect(() => getCreatedObjectCapacity(6, 7)).toThrow(/volume/);
});

it("uses the full Move Object rank as Strength without allowing equipped targets", () => {
  expect(() => assertBasicMoveObjectCapacity(4, { unattended: true, massRank: 4 })).not.toThrow();
  expect(() => assertBasicMoveObjectCapacity(4, { unattended: true, massRank: 5 })).toThrow(/massa/);
  expect(() => assertBasicMoveObjectCapacity(4, { unattended: false, massRank: 1 })).toThrow(/desassistido/);
});

it("requires the correct rank minus six and an exact directed pair for basic Transform", () => {
  const pair = { from: "iron", to: "wood" } as const;
  const object = { material: "iron", massRank: -1, unattended: true } as const;
  expect(() => assertBasicTransformCapacity(5, 2, object, "wood", pair)).not.toThrow();
  expect(() => assertBasicTransformCapacity(5, 5, object, "glass")).not.toThrow();
  expect(() => assertBasicTransformCapacity(4, 2, object, "wood", pair)).toThrow(/massa/);
  expect(() => assertBasicTransformCapacity(5, 2, object, "glass", pair)).toThrow(/par de materiais/);
  expect(() => assertBasicTransformCapacity(5, 4, object, "wood", pair)).toThrow(/par de materiais/);
});
