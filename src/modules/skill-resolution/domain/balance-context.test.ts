import { describe, expect, it } from "vitest";
import {
  balanceSurfaces,
  buildBalanceDifficulty,
  defaultBalanceOptions,
  describeBalanceResult,
} from "./balance-context";

describe("balance context (Handbook p. 115)", () => {
  it("has the five published base classes", () => {
    expect(
      balanceSurfaces.map(
        ({ id }) =>
          buildBalanceDifficulty({ ...defaultBalanceOptions, surface: id }).dc,
      ),
    ).toEqual([0, 5, 10, 15, 20]);
  });
  it("separates terrain from the optional +5 to avoid Vulnerable", () => {
    expect(
      buildBalanceDifficulty({
        ...defaultBalanceOptions,
        surface: "beam",
        slippery: "severe",
        uneven: "slight",
        avoidVulnerability: true,
      }),
    ).toEqual({ dc: 27, originalDc: 22, vulnerable: false });
    expect(buildBalanceDifficulty(defaultBalanceOptions).vulnerable).toBe(true);
  });
  it("distinguishes advance, maintaining balance and falling", () => {
    expect(describeBalanceResult("success", 1)).toContain("−1 graduação");
    expect(describeBalanceResult("failure", -1)).toContain("não avança");
    expect(describeBalanceResult("failure", -2)).toContain("cai");
  });
});
