import { describe, expect, it } from "vitest";
import { resolveSceneSearch } from "./search-scene";
import {
  buildContextualSkillTarget,
  describeContextualSkillResult,
} from "./contextual-skill-uses";

describe("search a scene (Handbook pp. 11, 123)", () => {
  it("uses the book's ordinary and obscure CDs and preserves GM discretion above 25", () => {
    expect(resolveSceneSearch()).toEqual({ dc: 10 });
    expect(resolveSceneSearch({ difficulty: "obscure" })).toEqual({ dc: 20 });
    expect(
      buildContextualSkillTarget("INVESTIGACAO", "search-scene", {
        sceneSearch: { difficulty: "well-hidden", gmDifficulty: 32 },
      }),
    ).toMatchObject({ target: { value: 32, kind: "cd" }, modifiers: [] });
    expect(() =>
      resolveSceneSearch({ difficulty: "well-hidden", gmDifficulty: 24 }),
    ).toThrow();
    expect(() =>
      resolveSceneSearch({ difficulty: "obscure", gmDifficulty: 30 }),
    ).toThrow();
    expect(() =>
      buildContextualSkillTarget("INTUICAO", "search-scene"),
    ).toThrow();
  });

  it("reproduces the square-foot and square-mile examples without squaring the units", () => {
    expect(
      resolveSceneSearch({
        difficulty: "ordinary",
        area: { value: 60, unit: "square-feet" },
      }),
    ).toMatchObject({ dc: 10, timeRank: 3, timeLabel: "1 minuto" });
    expect(
      resolveSceneSearch({
        difficulty: "obscure",
        area: { value: 1, unit: "square-miles" },
      }),
    ).toMatchObject({ dc: 20, timeRank: 10, timeLabel: "2 horas" });
    expect(
      resolveSceneSearch({
        difficulty: "obscure",
        area: { value: 20, unit: "square-yards" },
      }).timeRank,
    ).toBe(3);
    expect(() =>
      resolveSceneSearch({
        difficulty: "ordinary",
        area: { value: 0, unit: "square-feet" },
      }),
    ).toThrow();
  });

  it.each([
    [1, "gerais"],
    [2, "específicas"],
    [3, "restritas"],
    [4, "protegidas"],
  ])("keeps successful information tier %d with the GM", (degree, kind) => {
    expect(
      describeContextualSkillResult("gather-local-rumors", "success", degree),
    ).toContain("informações " + kind);
    expect(
      describeContextualSkillResult("gather-local-rumors", "success", degree),
    ).toMatch(/o mestre decide/);
  });
});
