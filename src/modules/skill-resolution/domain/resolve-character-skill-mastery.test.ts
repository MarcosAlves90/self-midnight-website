import { describe, expect, it, vi } from "vitest";

import { resolveCharacterSkillMasteryCheck } from "./resolve-character-skill-mastery";
import type { CharacterSkillMasteryCheckRequest } from "./types";

const request: CharacterSkillMasteryCheckRequest = {
  skill: {
    skillId: "INVESTIGACAO",
    skills: [
      {
        id: "INVESTIGACAO",
        name: "Investigação",
        attribute: "INT",
        value: 4,
        others: 1,
      },
    ],
    attributes: [
      {
        id: "INT",
        name: "Inteligência",
        abbreviation: "INT",
        color: "blue",
        value: 3,
        type: "attribute",
      },
    ],
    modifiers: [{ label: "Circunstância", value: 2 }],
    target: { label: "CD", value: 15, kind: "cd" },
  },
  masteredSkillIds: ["INVESTIGACAO"],
};

describe("resolveCharacterSkillMasteryCheck", () => {
  it("composes the character skill before applying Skill Mastery", () => {
    const result = resolveCharacterSkillMasteryCheck(request);

    expect(result.request).toBe(request);
    expect(result.skill.mode).toBe("skill-mastery");
    expect(result.skill.request.skill.skillId).toBe("INVESTIGACAO");
    expect(result.skill.request.skill.modifiers).toEqual([
      { label: "Inteligência", value: 3 },
      { label: "Investigação", value: 4 },
      { label: "Outros", value: 1 },
      { label: "Circunstância", value: 2 },
    ]);
    expect(result.skill.check.request.d20).toBe(10);
    expect(result.skill.check.total).toBe(20);
  });

  it("rejects a skill that is not explicitly mastered", () => {
    const masteryRequest = {
      ...request,
      masteredSkillIds: ["PERCEPCAO"],
    };

    expect(() => resolveCharacterSkillMasteryCheck(masteryRequest)).toThrow(
      "skill is not mastered: INVESTIGACAO",
    );
  });

  it("rejects malformed contextual mastery requests before projection", () => {
    expect(() =>
      resolveCharacterSkillMasteryCheck({
        skill: null,
        masteredSkillIds: [],
      } as never),
    ).toThrow("character skill mastery skill must be an object");

    expect(() =>
      resolveCharacterSkillMasteryCheck({
        skill: request.skill,
        masteredSkillIds: "INVESTIGACAO",
      } as never),
    ).toThrow("character mastered skill ids must be a list");
  });

  it("preserves the training rule from the character projection", () => {
    const untrainedRequest: CharacterSkillMasteryCheckRequest = {
      ...request,
      skill: {
        ...request.skill,
        skillId: "FURTIVIDADE",
        skills: [
          {
            id: "FURTIVIDADE",
            name: "Furtividade",
            attribute: "AGI",
            value: 0,
            onlyTrained: true,
          },
        ],
        attributes: [
          {
            id: "AGI",
            name: "Agilidade",
            abbreviation: "AGI",
            color: "amber",
            value: 2,
            type: "attribute",
          },
        ],
      },
      masteredSkillIds: ["FURTIVIDADE"],
    };

    expect(() => resolveCharacterSkillMasteryCheck(untrainedRequest)).toThrow(
      "skill requires training",
    );
  });

  it("requires the skill attribute to be present", () => {
    const invalidRequest: CharacterSkillMasteryCheckRequest = {
      ...request,
      skill: { ...request.skill, attributes: [] },
    };

    expect(() => resolveCharacterSkillMasteryCheck(invalidRequest)).toThrow(
      "attribute not found: INT",
    );
  });

  it("does not mutate character data or mastery ids", () => {
    const masteryRequest = structuredClone(request);
    const before = structuredClone(masteryRequest);
    const random = vi.spyOn(Math, "random");

    resolveCharacterSkillMasteryCheck(masteryRequest);

    expect(random).not.toHaveBeenCalled();
    expect(masteryRequest).toEqual(before);

    random.mockRestore();
  });
});
