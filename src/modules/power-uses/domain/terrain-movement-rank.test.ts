import { describe, expect, it } from "vitest";
import { resolveTerrainMovementRank } from "./terrain-movement-rank";

describe("terrain-dependent movement speed", () => {
  it.each([
    ["loose-soil", 3],
    ["packed-earth", 2],
    ["rock", 1],
  ] as const)("uses Burrowing 8 against confirmed %s at rank %i", (medium, rank) => {
    expect(resolveTerrainMovementRank("escavacao", 8, [medium, medium])).toEqual({ status: "verified", rank });
  });

  it("keeps valid negative speed ranks", () => {
    expect(resolveTerrainMovementRank("natacao", 1, ["water"])).toEqual({ status: "verified", rank: -1 });
    expect(resolveTerrainMovementRank("escavacao", 1, ["rock"])).toEqual({ status: "verified", rank: -6 });
  });

  it("leaves unconfirmed, incompatible and mixed terrain to the GM", () => {
    expect(resolveTerrainMovementRank("escavacao", 8, [])).toEqual({ status: "adjudication", reason: "missing-medium" });
    expect(resolveTerrainMovementRank("escavacao", 8, ["rock", undefined])).toEqual({ status: "adjudication", reason: "missing-medium" });
    expect(resolveTerrainMovementRank("natacao", 8, ["water", "rock"])).toEqual({ status: "adjudication", reason: "incompatible-medium" });
    expect(resolveTerrainMovementRank("escavacao", 8, ["water"])).toEqual({ status: "adjudication", reason: "incompatible-medium" });
    expect(resolveTerrainMovementRank("escavacao", 8, ["rock", "loose-soil"])).toEqual({ status: "adjudication", reason: "mixed-medium" });
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])("rejects invalid bought rank %s", (rank) => {
    expect(() => resolveTerrainMovementRank("natacao", rank, ["water"])).toThrow(/graduação/);
  });
});
