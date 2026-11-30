import { expect, it, vi } from "vitest";
import { resolveCounteringCheck } from "./resolve-countering-check";

const side = (rank: number) => ({ label: "Efeito", rank });
function sequence(...values: number[]) {
  return vi.fn(() => {
    const value = values.shift();
    if (value === undefined) throw new Error("Rolagem inesperada");
    return value;
  });
}

it("uses effective ranks, then shared tie resolution without another die for unequal ranks", () => {
  const roll = sequence(7, 9);
  expect(resolveCounteringCheck(side(7), side(5), roll)).toEqual({
    outcome: "countered",
    firstD20: 7,
    secondD20: 9,
    firstTotal: 14,
    secondTotal: 14,
  });
  expect(roll).toHaveBeenCalledTimes(2);
});

it("records the single tie die for equal ranks and rejects invalid ranks before rolling", () => {
  const roll = sequence(7, 7, 20);
  const result = resolveCounteringCheck(side(7), side(7), roll);
  expect(result).toMatchObject({
    firstTotal: 14,
    secondTotal: 14,
    tieBreakD20: 20,
  });
  expect(roll).toHaveBeenCalledTimes(3);
  const invalid = sequence();
  expect(() =>
    resolveCounteringCheck(side(7), side(Number.MAX_SAFE_INTEGER), invalid),
  ).toThrow(/graduações/);
  expect(invalid).not.toHaveBeenCalled();
});
