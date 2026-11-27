import { describe, expect, it } from "vitest";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import {
  buildContextualSkillTarget,
  describeContextualSkillResult,
  listContextualSkillUses,
} from "./contextual-skill-uses";
import { resolveCharacterSkillCheckOutcome } from "./resolve-character-skill";

describe("contextual skill uses", () => {
  it("lists distinct task-specific DCs without assigning a preset to Expertise or attack skills", () => {
    expect(listContextualSkillUses("INVESTIGACAO").map(({ dc }) => dc)).toEqual(
      [10, 15],
    );
    expect(listContextualSkillUses("ESPECIALIDADE")).toEqual([]);
    expect(listContextualSkillUses("COMBATE_CORPO_A_CORPO")).toEqual([]);
    expect(() => buildContextualSkillTarget("PERSUASAO", "diagnose")).toThrow();
    expect(
      buildContextualSkillTarget("INTUICAO", "evaluate-mood").target.value,
    ).toBe(20);
  });

  it("reuses the resolver's trained-only requirement and counts the medical supplies penalty", () => {
    const skill = INITIAL_SKILLS.find(({ id }) => id === "TRATAMENTO")!;
    const context = buildContextualSkillTarget(skill.id, "diagnose", {
      withoutSupplies: true,
    });
    const request = {
      skillId: skill.id,
      skills: [{ ...skill, value: 0 }],
      attributes: [
        {
          id: "INT",
          name: "Intelecto",
          abbreviation: "INT",
          color: "blue",
          value: 2,
          type: "attribute" as const,
        },
      ],
      ...context,
    };
    expect(() => resolveCharacterSkillCheckOutcome(request, () => 12)).toThrow(
      /requires training/,
    );
    const result = resolveCharacterSkillCheckOutcome(
      { ...request, skills: [{ ...skill, value: 1 }] },
      () => 12,
    );
    expect(result).toMatchObject({
      kind: "resolved",
      result: { skill: { check: { total: 10, outcome: "success" } } },
    });
  });

  it("derives advice, not an NPC mutation, from confirmed degree thresholds", () => {
    expect(
      describeContextualSkillResult("influence-attitude", "success", 1),
    ).toContain("1 passo");
    expect(
      describeContextualSkillResult("influence-attitude", "success", 3),
    ).toContain("2 passo");
    expect(
      describeContextualSkillResult("influence-attitude", "failure", -1),
    ).toMatch(/não indica mudança/);
    expect(
      describeContextualSkillResult("influence-attitude", "failure", -2),
    ).toMatch(/piorar um passo/);
    expect(
      describeContextualSkillResult("evaluate-mood", "failure", -2),
    ).toMatch(/mestre/);
  });
});
