import { describe, expect, it } from "vitest";

import { getPowerSavingThrowDifficulty } from "./power-saving-difficulty";

describe("getPowerSavingThrowDifficulty", () => {
  it("derives a CD from the effective power rank", () => {
    expect(getPowerSavingThrowDifficulty(5)).toEqual({
      label: "CD",
      value: 15,
      kind: "cd",
    });
    expect(getPowerSavingThrowDifficulty(0)).toEqual({
      label: "CD",
      value: 10,
      kind: "cd",
    });
  });

  it("accepts a meaningful custom label", () => {
    expect(getPowerSavingThrowDifficulty(7, "Resistência")).toEqual({
      label: "Resistência",
      value: 17,
      kind: "cd",
    });
  });

  it.each([
    ["negative", -1],
    ["fractional", 1.5],
    ["infinite", Number.POSITIVE_INFINITY],
  ])("rejects a %s rank", (_description, rank) => {
    expect(() => getPowerSavingThrowDifficulty(rank)).toThrow(
      "power saving throw rank must be a non-negative integer",
    );
  });

  it("rejects an empty custom label", () => {
    expect(() => getPowerSavingThrowDifficulty(5, " ")).toThrow(
      "power saving throw label must not be empty",
    );
  });
});
