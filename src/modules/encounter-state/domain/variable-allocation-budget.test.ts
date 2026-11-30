import { expect, it } from "vitest";
import { allocateVariablePool } from "./variable-allocation-budget";

const options = [
  { id: "a", scope: "heat-adaptation", computedCost: 2, legalAtPowerLevel: true },
  { id: "b", scope: "heat-adaptation", computedCost: 3, legalAtPowerLevel: true },
  { id: "c", scope: "heat-adaptation", computedCost: 4, legalAtPowerLevel: true },
  { id: "d", scope: "cold-adaptation", computedCost: 1, legalAtPowerLevel: true },
  { id: "e", scope: "heat-adaptation", computedCost: 1, legalAtPowerLevel: false },
] as const;

it("spends only 5 PP per Variable rank and never rewrites the authored menu", () => {
  expect(allocateVariablePool(1, "heat-adaptation", options, ["a", "b"])).toEqual({ available: 0, spent: 5, ids: ["a", "b"] });
  expect(allocateVariablePool(2, "heat-adaptation", options, [])).toEqual({ available: 10, spent: 0, ids: [] });
  expect(() => allocateVariablePool(1, "heat-adaptation", options, ["b", "c"])).toThrow(/orçamento/);
});

it("rejects duplicates, unknown IDs, other descriptors and otherwise cheap PL violations", () => {
  for (const selected of [["a", "a"], ["x"], ["d"], ["e"]]) {
    expect(() => allocateVariablePool(2, "heat-adaptation", options, selected)).toThrow();
  }
  expect(() => allocateVariablePool(2, "heat-adaptation", [...options, options[0]], ["a"])).toThrow();
});
