import { describe, expect, it } from "vitest";

import {
  resolveCharacterChooseOneSkillCheck,
  resolveCharacterChooseOneSkillCheckOutcome,
  resolveCharacterChooseTwentySkillCheck,
  resolveCharacterChooseTwentySkillCheckOutcome,
  resolveCharacterRoutineSkillCheck,
  resolveCharacterRoutineSkillCheckOutcome,
} from "./resolve-character-fixed-skill";
import type { CharacterSkillCheckRequest } from "./types";
import { applySessionEvent, createSessionState } from "../../session-state";

const request: CharacterSkillCheckRequest = {
  skillId: "INVESTIGACAO",
  skills: [
    {
      id: "INVESTIGACAO",
      name: "Investigação",
      attribute: "INT",
      value: 14,
      onlyTrained: true,
    },
  ],
  attributes: [
    {
      id: "INT",
      name: "Intelecto",
      abbreviation: "INT",
      color: "blue",
      value: 3,
      type: "attribute",
    },
  ],
  target: { label: "CD", value: 18, kind: "cd" },
};

describe("character fixed skill checks", () => {
  it("composes a character routine check with d20 ten", () => {
    const result = resolveCharacterRoutineSkillCheck(request);

    expect(result.request).toBe(request);
    expect(result.skill.mode).toBe("routine");
    expect(result.skill.check.request.d20).toBe(10);
    expect(result.skill.check.total).toBe(27);
  });

  it("composes an eligible character choose-one check", () => {
    const result = resolveCharacterChooseOneSkillCheck(request);

    expect(result.skill.mode).toBe("choose-one");
    expect(result.skill.check.request.d20).toBe(1);
    expect(result.skill.check.total).toBe(18);
    expect(result.skill.check.outcome).toBe("success");
  });

  it("composes a character choose-twenty check", () => {
    const result = resolveCharacterChooseTwentySkillCheck(request);

    expect(result.skill.mode).toBe("choose-twenty");
    expect(result.skill.check.request.d20).toBe(20);
    expect(result.skill.check.total).toBe(37);
  });

  it("rejects choose-one when the character bonus is insufficient", () => {
    expect(() =>
      resolveCharacterChooseOneSkillCheck({
        ...request,
        target: { label: "CD", value: 19, kind: "cd" },
      }),
    ).toThrow("choose one requires total bonus of at least target minus one");
  });

  it("does not mutate the character request", () => {
    const before = structuredClone(request);

    resolveCharacterRoutineSkillCheck(request);
    resolveCharacterChooseOneSkillCheck(request);
    resolveCharacterChooseTwentySkillCheck(request);

    expect(request).toEqual(before);
  });

  it("returns an automatic failure for an absent ability in routine mode", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
      absentAbilities: ["INT"],
    }).state;
    const before = structuredClone(session);

    const result = resolveCharacterRoutineSkillCheckOutcome({
      ...request,
      session,
      participantId: "hero-1",
    });

    expect(result).toMatchObject({
      kind: "automatic-failure",
      mode: "routine",
      requiredAbilityId: "INT",
      outcome: "failure",
      skill: { skillId: "INVESTIGACAO" },
    });
    expect(result).not.toHaveProperty("result");
    expect(result).not.toHaveProperty("skill.check");
    expect(session).toEqual(before);
  });

  it("returns an automatic failure for an absent ability in choose-one mode", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
      absentAbilities: ["INT"],
    }).state;

    const result = resolveCharacterChooseOneSkillCheckOutcome({
      ...request,
      target: { label: "CD", value: 100, kind: "cd" },
      session,
      participantId: "hero-1",
    });

    expect(result).toMatchObject({
      kind: "automatic-failure",
      mode: "choose-one",
      requiredAbilityId: "INT",
      outcome: "failure",
    });
    expect(result).not.toHaveProperty("result");
    expect(result).not.toHaveProperty("skill.check");
  });

  it("returns an automatic failure for an absent ability in choose-twenty mode", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
      absentAbilities: ["INT"],
    }).state;

    const result = resolveCharacterChooseTwentySkillCheckOutcome({
      ...request,
      session,
      participantId: "hero-1",
    });

    expect(result).toMatchObject({
      kind: "automatic-failure",
      mode: "choose-twenty",
      requiredAbilityId: "INT",
      outcome: "failure",
    });
    expect(result).not.toHaveProperty("result");
    expect(result).not.toHaveProperty("skill.check");
  });

  it("preserves each fixed mode when the required ability is available", () => {
    const routine = resolveCharacterRoutineSkillCheckOutcome(request);
    const chooseOne = resolveCharacterChooseOneSkillCheckOutcome(request);
    const chooseTwenty = resolveCharacterChooseTwentySkillCheckOutcome(request);

    expect(routine).toMatchObject({
      kind: "resolved",
      result: { skill: { mode: "routine", check: { request: { d20: 10 } } } },
    });
    expect(chooseOne).toMatchObject({
      kind: "resolved",
      result: {
        skill: { mode: "choose-one", check: { request: { d20: 1 } } },
      },
    });
    expect(chooseTwenty).toMatchObject({
      kind: "resolved",
      result: {
        skill: { mode: "choose-twenty", check: { request: { d20: 20 } } },
      },
    });
  });

  it("does not apply the untrained Expertise exception to routine checks", () => {
    const expertiseRequest = {
      ...request,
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
    } as CharacterSkillCheckRequest;

    expect(() =>
      resolveCharacterRoutineSkillCheckOutcome(expertiseRequest),
    ).toThrow("only valid for normal skill checks");
  });
});
