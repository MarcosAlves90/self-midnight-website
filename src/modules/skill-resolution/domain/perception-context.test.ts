import { describe, expect, it } from "vitest";
import {
  buildPerceptionDifficulty,
  defaultPerceptionOptions,
  describePerceptionResult,
} from "./perception-context";
import {
  buildContextualSkillTarget,
  describeContextualSkillResult,
} from "./contextual-skill-uses";

describe("perception context (Handbook pp. 123–124)", () => {
  it("computes difficulty modifiers separately from distance on the check", () => {
    expect(
      buildPerceptionDifficulty("hearing", {
        subtle: true,
        barrier: "door",
        distanceFeet: 59,
        awakening: true,
      }),
    ).toEqual({ dc: 25, modifiers: [{ label: "Distância", value: -5 }] });
    expect(
      buildPerceptionDifficulty("hearing", {
        subtle: false,
        barrier: "wall",
        distanceFeet: 9,
        awakening: false,
      }),
    ).toEqual({ dc: 15, modifiers: [] });
    expect(buildPerceptionDifficulty("sight")).toEqual({
      dc: 5,
      modifiers: [],
    });
  });

  it("permits actual GM visual difficulty and rejects hearing inputs on sight", () => {
    expect(
      buildContextualSkillTarget("PERCEPCAO", "see-stimulus", {
        perception: {
          ...defaultPerceptionOptions,
          visualDifficulty: 18,
          distanceFeet: 10,
        },
      }),
    ).toMatchObject({
      target: { value: 18 },
      modifiers: [{ label: "Distância", value: -1 }],
    });
    expect(() =>
      buildPerceptionDifficulty("sight", {
        ...defaultPerceptionOptions,
        barrier: "door",
      }),
    ).toThrow();
    expect(() =>
      buildPerceptionDifficulty("sight", {
        ...defaultPerceptionOptions,
        distanceFeet: -1,
      }),
    ).toThrow();
    expect(() =>
      buildPerceptionDifficulty("sight", {
        ...defaultPerceptionOptions,
        visualDifficulty: 4,
      }),
    ).toThrow();
  });

  it("does not grant details early or reveal a non-existent stimulus on a failed roll", () => {
    expect(describePerceptionResult("success", 2)).toContain(
      "sem necessariamente identificar",
    );
    expect(describePerceptionResult("success", 3)).toMatch(/percebe detalhes/);
    expect(describePerceptionResult("failure", -2)).toContain("não confirma");
  });

  it("distinguishes a fixed +1 speed rise from the fall reduction per degree", () => {
    expect(
      buildContextualSkillTarget("ATLETISMO", "run-faster").target.value,
    ).toBe(15);
    expect(describeContextualSkillResult("run-faster", "success", 4)).toContain(
      "uma graduação por uma rodada",
    );
    expect(buildContextualSkillTarget("ACRO", "tumble-fall").target.value).toBe(
      5,
    );
    expect(
      describeContextualSkillResult("tumble-fall", "success", 3),
    ).toContain("3 graduação");
  });
});
