import { describe, expect, it } from "vitest";
import { d20Frame, isD20Face } from "./d20-mesh";

describe("authoritative d20 geometry", () => {
  it.each(Array.from({ length: 20 }, (_, index) => index + 1))("settles on face %i exactly", (face) => {
    const visible = d20Frame(face, 1, 0);
    expect(visible.at(-1)?.face).toBe(face);
    expect(visible.at(-1)?.facing).toBeCloseTo(1);
    expect(d20Frame(face, 1, 9)).toEqual(visible);
  });

  it("never substitutes a face for malformed input", () => {
    for (const invalid of [0, 21, 1.2, NaN]) {
      expect(isD20Face(invalid)).toBe(false);
      expect(d20Frame(invalid, 1, 0)).toEqual([]);
    }
  });
});
