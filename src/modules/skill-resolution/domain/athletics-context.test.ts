import { describe, expect, it } from "vitest";
import {
  buildTraversalDifficulty,
  defaultTraversalOptions,
  jumpKinds,
} from "./athletics-context";
import {
  buildContextualSkillTarget,
  describeContextualSkillResult,
} from "./contextual-skill-uses";

describe("Athletics locations (Handbook pp. 116–117)", () => {
  it("combines wall bracing, length, slipperiness, relative speed and the independent lack of tools penalty", () => {
    expect(
      buildTraversalDifficulty("climb", {
        ...defaultTraversalOptions,
        surface: "rough",
        bracing: "opposite",
        shortClimb: true,
        slippery: "severe",
        extraSpeed: 1,
        avoidVulnerability: true,
        withoutTools: true,
      }),
    ).toEqual({
      dc: 20,
      modifiers: [{ label: "Sem ferramentas exigidas", value: -5 }],
      speedAdjustment: -1,
    });
    expect(
      describeContextualSkillResult("climb-surface", "failure", -1),
    ).toMatch(/não ganha altura/);
    expect(
      describeContextualSkillResult("climb-surface", "failure", -2),
    ).toMatch(/cai/);
  });
  it("allows swimming in rough water or a rescue without speeding beyond land speed", () => {
    expect(
      buildTraversalDifficulty("swim", {
        ...defaultTraversalOptions,
        water: "storm",
        rescue: true,
        extraSpeed: 2,
      }),
    ).toMatchObject({ dc: 35, speedAdjustment: 0 });
    expect(
      buildContextualSkillTarget("ATLETISMO", "swim-water").target.value,
    ).toBe(10);
    expect(
      describeContextualSkillResult("swim-water", "failure", -2),
    ).toContain("afunda");
  });
  it("maps all four jump distances using the ordinary Athletics totals, not the Leaping power", () => {
    expect(
      jumpKinds.map(
        ({ id }) =>
          buildTraversalDifficulty("jump", {
            ...defaultTraversalOptions,
            jumpKind: id,
            jumpFeet: 3.1,
          }).dc,
      ),
    ).toEqual([4, 7, 16, 31]);
    expect(
      buildContextualSkillTarget("ATLETISMO", "ordinary-jump").target.value,
    ).toBe(10);
    expect(() =>
      buildTraversalDifficulty("jump", {
        ...defaultTraversalOptions,
        jumpFeet: 0,
      }),
    ).toThrow();
  });
});
