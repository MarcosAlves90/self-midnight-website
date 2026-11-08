import { describe, expect, it, vi } from "vitest";

import {
  resolveCharacterSkillMasteryCheck,
  resolveCharacterSkillMasteryCheckOutcome,
} from "./resolve-character-skill-mastery";
import type { CharacterSkillMasteryCheckRequest } from "./types";
import { applySessionEvent, createSessionState } from "../../session-state";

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

  it("does not apply the untrained Expertise exception through Skill Mastery", () => {
    const expertiseRequest = {
      ...request,
      skill: {
        ...request.skill,
        skillId: "ESPECIALIDADE-1",
        skills: [
          {
            id: "ESPECIALIDADE-1",
            parentId: "ESPECIALIDADE",
            specialization: "Ciência",
            name: "Especialidade: Ciência",
            attribute: "INT",
            value: 0,
            onlyTrained: true,
          },
        ],
        targetMode: "difficulty",
        expertiseUntrainedAdjudication: {
          taskContext: "Identificar um fato científico comum",
          gmApproved: true,
        },
      },
      masteredSkillIds: ["ESPECIALIDADE-1"],
    } as CharacterSkillMasteryCheckRequest;

    expect(() =>
      resolveCharacterSkillMasteryCheckOutcome(expertiseRequest),
    ).toThrow("only valid for normal skill checks");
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

  it("returns automatic failure before routine resolution for absent mastery", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
      absentAbilities: ["INT"],
    }).state;
    const before = structuredClone(session);

    const result = resolveCharacterSkillMasteryCheckOutcome({
      ...request,
      skill: {
        ...request.skill,
        session,
        participantId: "hero-1",
      },
    });

    expect(result).toMatchObject({
      kind: "automatic-failure",
      mode: "skill-mastery",
      requiredAbilityId: "INT",
      outcome: "failure",
      skill: { skillId: "INVESTIGACAO" },
    });
    expect(result).not.toHaveProperty("result");
    expect(result).not.toHaveProperty("skill.check");
    expect(session).toEqual(before);
  });

  it("preserves the routine result when mastery is available", () => {
    const result = resolveCharacterSkillMasteryCheckOutcome(request);

    expect(result).toMatchObject({
      kind: "resolved",
      result: {
        skill: {
          mode: "skill-mastery",
          check: { request: { d20: 10 }, total: 20 },
        },
      },
    });
  });

  it("validates mastery before absent ability can produce an outcome", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
      absentAbilities: ["INT"],
    }).state;

    expect(() =>
      resolveCharacterSkillMasteryCheckOutcome({
        ...request,
        skill: { ...request.skill, session, participantId: "hero-1" },
        masteredSkillIds: ["PERCEPCAO"],
      }),
    ).toThrow("skill is not mastered: INVESTIGACAO");
  });
});
