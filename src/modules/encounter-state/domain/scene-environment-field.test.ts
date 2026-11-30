import { expect, it } from "vitest";
import { getEnvironmentConsequence, getEnvironmentRadiusFeet, isInsideEnvironmentField, reduceNaturalDarknessWithEnvironment } from "./scene-environment-field";

it("uses the canonical radius, including rounded distance ranks instead of raw doubling", () => {
  expect([1, 2, 3, 4, 20].map(getEnvironmentRadiusFeet)).toEqual([30, 60, 120, 250, 10_560_000]);
  expect([0, 1.5, 21, Infinity].map(getEnvironmentRadiusFeet)).toEqual([undefined, undefined, undefined, undefined]);
});

it("requires confirmed positions and respects the exact radius boundary", () => {
  const source = { x: -5, y: 10 };
  expect(isInsideEnvironmentField(source, { x: 13, y: 34 }, 1)).toBe(true);
  expect(isInsideEnvironmentField(source, { x: 14, y: 34 }, 1)).toBe(false);
  expect(isInsideEnvironmentField(source, undefined, 1)).toBe(false);
});

it("returns distinct bought tiers and does not convert ordinary light into an automatic counter", () => {
  expect(getEnvironmentConsequence("cold", 2)).toEqual({ kind: "cold", exposure: "extreme" });
  expect(getEnvironmentConsequence("impeded-movement", 1)).toEqual({ kind: "impeded-movement", speedRankReduction: 1 });
  expect(getEnvironmentConsequence("visibility", 2)).toEqual({ kind: "visibility", perceptionModifier: -5 });
  expect(reduceNaturalDarknessWithEnvironment("total", "natural", 1)).toBe("partial");
  expect(reduceNaturalDarknessWithEnvironment("total", "natural", 2)).toBe("none");
  expect(reduceNaturalDarknessWithEnvironment("total", "power", 2)).toBe("total");
  expect(reduceNaturalDarknessWithEnvironment("partial", "other", 2)).toBe("partial");
});
