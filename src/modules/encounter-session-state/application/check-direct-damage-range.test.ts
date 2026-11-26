import { describe, expect, it } from "vitest";
import { checkDirectDamageRange } from "./check-direct-damage-range";

const origin = { x: -3, y: 0 };

describe("direct Damage range on the encounter plane", () => {
  it("uses inclusive Euclidean close reach independently of Damage rank", () => {
    const close = { range: "close", rank: 8 } as const;
    expect(checkDirectDamageRange(origin, { x: 0, y: 4 }, close)).toEqual({
      eligible: true,
      attackPenalty: 0,
    });
    expect(checkDirectDamageRange(origin, { x: 1, y: 4 }, close)).toEqual({
      eligible: false,
      message: "Alvo fora de alcance (máximo: 5 pés).",
    });
  });

  it("includes an exact long-range diagonal without rounding it outside", () => {
    expect(
      checkDirectDamageRange(
        { x: 0, y: 0 },
        { x: 480, y: 140 },
        { range: "ranged", rank: 5 },
      ),
    ).toEqual({ eligible: true, attackPenalty: -5 });
  });

  it("extends physical reach and all ranged bands with the appropriate extras", () => {
    const close = { range: "close", rank: 2, rangeExtraRanks: 1 } as const;
    expect(checkDirectDamageRange(origin, { x: 7, y: 0 }, close)).toMatchObject(
      {
        eligible: true,
      },
    );
    expect(checkDirectDamageRange(origin, { x: 8, y: 0 }, close)).toMatchObject(
      {
        eligible: false,
      },
    );
    const ranged = { range: "ranged", rank: 1, rangeExtraRanks: 2 } as const;
    for (const [distance, attackPenalty] of [
      [100, 0],
      [200, -2],
      [400, -5],
    ]) {
      expect(
        checkDirectDamageRange(origin, { x: distance - 3, y: 0 }, ranged),
      ).toEqual({ eligible: true, attackPenalty });
    }
    expect(
      checkDirectDamageRange(origin, { x: 398, y: 0 }, ranged),
    ).toMatchObject({
      eligible: false,
    });
  });

  it("uses the Handbook diminished range distance bands", () => {
    const profile = {
      range: "ranged",
      rank: 2,
      diminishedRangeRanks: 3,
    } as const;
    expect(checkDirectDamageRange(origin, { x: 1, y: 0 }, profile)).toEqual({
      eligible: true,
      attackPenalty: 0,
    });
    expect(checkDirectDamageRange(origin, { x: 7, y: 0 }, profile)).toEqual({
      eligible: true,
      attackPenalty: -2,
    });
    expect(checkDirectDamageRange(origin, { x: 17, y: 0 }, profile)).toEqual({
      eligible: true,
      attackPenalty: -5,
    });
    expect(
      checkDirectDamageRange(origin, { x: 18, y: 0 }, profile),
    ).toMatchObject({
      eligible: false,
    });
  });

  it.each([
    null,
    { x: 1 },
    { x: 1.5, y: 3 },
    { x: NaN, y: 0 },
    { x: 0, y: 0, z: 0 },
  ])("rejects invalid or non-2D positions: %j", (invalid) => {
    const range = { range: "ranged", rank: 5 } as const;
    expect(checkDirectDamageRange(invalid, origin, range)).toMatchObject({
      eligible: false,
      message: expect.stringContaining("atacante"),
    });
    expect(checkDirectDamageRange(origin, invalid, range)).toMatchObject({
      eligible: false,
      message: expect.stringContaining("alvo"),
    });
  });
});
