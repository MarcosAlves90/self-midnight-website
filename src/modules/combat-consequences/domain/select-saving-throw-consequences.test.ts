import { describe, expect, it } from "vitest";

import { resolveSavingThrow } from "../../combat-resolution";
import type { SavingThrowConsequence } from "./types";
import {
  selectSavingThrowConsequences,
  type SavingThrowConsequenceRule,
} from "./select-saving-throw-consequences";

const request = {
  attackerId: "villain-1",
  targetId: "hero-1",
  effectId: "effect-1",
  save: "fortitude" as const,
  modifiers: [],
  difficulty: { label: "CD", value: 15, kind: "cd" as const },
};

function resolveSavingThrowFor(d20: number) {
  return resolveSavingThrow(request, () => d20);
}

function damage(amount: number): SavingThrowConsequence {
  return { kind: "damage", amount };
}

const rules: readonly SavingThrowConsequenceRule[] = [
  { failureDegree: 1, consequences: [damage(1)] },
  { failureDegree: 2, consequences: [damage(2), { kind: "fatigue", amount: 1 }] },
  { failureDegree: 3, consequences: [damage(3)] },
];

describe("saving throw consequence table", () => {
  it("selects the highest threshold reached", () => {
    const result = selectSavingThrowConsequences(
      resolveSavingThrowFor(5),
      rules,
    );

    expect(result.rule?.failureDegree).toBe(3);
    expect(result.consequences).toEqual(rules[2].consequences);
  });

  it("selects correctly when the table is unsorted", () => {
    const result = selectSavingThrowConsequences(
      resolveSavingThrowFor(5),
      [rules[2], rules[0], rules[1]],
    );

    expect(result.rule?.failureDegree).toBe(3);
  });

  it("returns an empty selection for resistance or an unreached threshold", () => {
    const resisted = selectSavingThrowConsequences(
      resolveSavingThrowFor(15),
      rules,
    );
    const belowFirst = selectSavingThrowConsequences(
      resolveSavingThrowFor(14),
      rules.slice(1),
    );

    expect(resisted).toMatchObject({ rule: null, consequences: [] });
    expect(belowFirst).toMatchObject({ rule: null, consequences: [] });
  });

  it.each([
    [
      "empty table",
      [],
      "saving throw consequence rules must not be empty",
    ],
    [
      "duplicate threshold",
      [rules[0], rules[0]],
      "saving throw consequence failure degrees must be unique",
    ],
    [
      "invalid threshold",
      [{ failureDegree: 0, consequences: [damage(1)] }],
      "saving throw consequence failure degree must be a positive integer",
    ],
    [
      "empty consequence list",
      [{ failureDegree: 1, consequences: [] }],
      "saving throw consequence list must not be empty",
    ],
  ] as const)("rejects %s", (_label, invalidRules, message) => {
    expect(() =>
      selectSavingThrowConsequences(resolveSavingThrowFor(10), invalidRules),
    ).toThrow(message);
  });

  it("rejects a resolution whose outcome and degree disagree", () => {
    const invalidResolution = {
      ...resolveSavingThrowFor(10),
      outcome: "resisted",
    } as never;

    expect(() => selectSavingThrowConsequences(invalidResolution, rules)).toThrow(
      "saving throw outcome and degree do not match",
    );
  });

  it("does not mutate the table or resolution", () => {
    const resolution = resolveSavingThrowFor(5);
    const table = rules.map((rule) => ({
      ...rule,
      consequences: [...rule.consequences],
    }));
    const beforeResolution = structuredClone(resolution);
    const beforeTable = structuredClone(table);

    selectSavingThrowConsequences(resolution, table);

    expect(resolution).toEqual(beforeResolution);
    expect(table).toEqual(beforeTable);
  });
});
