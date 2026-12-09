import { expect, it, vi } from "vitest";
import { resolveOpposedCheck } from "@/modules/check-resolution";
import { retryOpposedDefense } from "./second-chance-opposed";

const side = { label: "skill", kind: "pericia", modifiers: [] } as const;
const tiedFailure = () => {
  const dice = [10, 10, 3];
  return resolveOpposedCheck({ first: side, second: side }, () => dice.shift()!);
};

it("does not reroll the tie-break when the defensive die did not improve", () => {
  const initial = tiedFailure();
  const retry = vi.fn().mockReturnValue(10);
  expect(retryOpposedDefense(initial, true, retry)).toBe(initial);
  expect(retry).toHaveBeenCalledTimes(1);
  expect(retryOpposedDefense(initial, false, retry)).toBe(initial);
  expect(retry).toHaveBeenCalledTimes(1);
});

it("rejects invalid dice even when the retry would be worse", () => {
  for (const invalid of [0, 21, 10.5, NaN]) {
    expect(() => retryOpposedDefense(tiedFailure(), true, () => invalid)).toThrow();
  }
});

it("uses the original opponent die when an improved defense newly ties", () => {
  const dice = [12, 8];
  const initial = resolveOpposedCheck({ first: side, second: side }, () => dice.shift()!);
  const retry = vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(20);
  expect(retryOpposedDefense(initial, true, retry)).toMatchObject({
    first: { request: { d20: 12 } }, second: { request: { d20: 12 } }, winner: "second",
  });
  expect(retry).toHaveBeenCalledTimes(2);
});
