import { describe, expect, it, vi } from "vitest";

import {
  getCharacterSkillCheckModifiers,
  resolveCharacterSkillCheck,
  resolveCharacterSkillCheckOutcome,
} from "./resolve-character-skill";
import type { CharacterSkillCheckRequest } from "./types";
import { applySessionEvent, createSessionState } from "../../session-state";

const request: CharacterSkillCheckRequest = {
  skillId: "INVESTIGACAO",
  skills: [
    {
      id: "INVESTIGACAO",
      name: "Investigação",
      attribute: "INT",
      value: 4,
      others: 1,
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
  target: { label: "CD", value: 15, kind: "cd" },
  modifiers: [{ label: "Cobertura de arquivos", value: 2 }],
};

type UntrainedExpertiseCheckRequest = CharacterSkillCheckRequest & {
  targetMode: "difficulty" | "passive-opposition";
  expertiseUntrainedAdjudication: {
    taskContext: string;
    gmApproved: boolean;
  };
};

function untrainedExpertiseRequest(
  overrides: Partial<UntrainedExpertiseCheckRequest> = {},
): UntrainedExpertiseCheckRequest {
  return {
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
    target: { label: "CD 12", value: 12, kind: "cd" },
    expertiseUntrainedAdjudication: {
      taskContext: "Identificar um fato científico comum",
      gmApproved: true,
    },
    ...overrides,
  };
}

describe("resolveCharacterSkillCheck", () => {
  it("projects named modifiers in a stable order", () => {
    expect(
      getCharacterSkillCheckModifiers({
        skill: request.skills[0],
        attributes: request.attributes,
      }),
    ).toEqual([
      { label: "Intelecto", value: 3 },
      { label: "Investigação", value: 4 },
      { label: "Outros", value: 1 },
    ]);
  });

  it("composes attribute, ranks, other bonus and circumstances", () => {
    const result = resolveCharacterSkillCheck(request, () => 7);

    expect(result.request).toBe(request);
    expect(result.skill.request.skillId).toBe(request.skillId);
    expect(result.skill.check.request.kind).toBe("pericia");
    expect(result.skill.check.request.modifiers).toEqual([
      { label: "Intelecto", value: 3 },
      { label: "Investigação", value: 4 },
      { label: "Outros", value: 1 },
      { label: "Cobertura de arquivos", value: 2 },
    ]);
    expect(result.skill.check.total).toBe(17);
    expect(result.skill.check.margin).toBe(2);
  });

  it.each([
    [5, 2, 3, -1, 7, 9],
    [1, -3, 1, -2, -2, -3],
    [0, undefined, 0, undefined, 0, 0],
    [1.5, 0.5, 1, -0.5, 2, 2.5],
  ] as const)("uses the ability adjustment exactly once (%s + %s)", (
    value, bonus, ranks, others, contribution, modifier,
  ) => {
    const result = resolveCharacterSkillCheck({
      ...request,
      attributes: [{ ...request.attributes[0], value, bonus }],
      skills: [{ ...request.skills[0], value: ranks, others, onlyTrained: false }],
      modifiers: [],
    }, () => 10);

    expect(result.skill.check.request.modifiers[0]).toEqual({
      label: "Intelecto",
      value: contribution,
    });
    expect(result.skill.check.total).toBe(10 + modifier);
  });

  it("rejects an unsafe ability adjustment instead of rolling a rounded value", () => {
    const roller = vi.fn(() => 10);
    expect(() => resolveCharacterSkillCheck({
      ...request,
      attributes: [{ ...request.attributes[0], value: Number.MAX_SAFE_INTEGER, bonus: 1 }],
    }, roller)).toThrow(/overflow/);
    expect(roller).not.toHaveBeenCalled();
  });

  it("allows an untrained skill with zero ranks", () => {
    const result = resolveCharacterSkillCheck(
      {
        ...request,
        skillId: "ATLETISMO",
        skills: [
          {
            ...request.skills[0],
            id: "ATLETISMO",
            name: "Atletismo",
            value: 0,
            others: 0,
            onlyTrained: false,
          },
        ],
      },
      () => 10,
    );

    expect(result.skill.check.total).toBe(15);
  });

  it("rejects a trained-only skill without ranks before rolling", () => {
    const roller = vi.fn(() => 10);

    expect(() =>
      resolveCharacterSkillCheck(
        {
          ...request,
          skills: [{ ...request.skills[0], value: 0 }],
        },
        roller,
      ),
    ).toThrow("skill requires training");
    expect(roller).not.toHaveBeenCalled();
  });

  it.each([10, 15])(
    "GM-approved untrained Expertise check preserves specialization and task context at DC %i",
    (dc) => {
      const expertiseRequest = untrainedExpertiseRequest({
        target: { label: `CD ${dc}`, value: dc, kind: "cd" },
      });
      const roller = vi.fn(() => 10);
      const outcome = resolveCharacterSkillCheckOutcome(
        expertiseRequest,
        roller,
      );

      expect(outcome.kind).toBe("resolved");
      if (outcome.kind !== "resolved")
        throw new Error("expected a resolved check");
      expect(outcome.result.request.skills[0]).toMatchObject({
        parentId: "ESPECIALIDADE",
        specialization: "Ciência",
      });
      expect(outcome.result.request.expertiseUntrainedAdjudication).toEqual(
        expertiseRequest.expertiseUntrainedAdjudication,
      );
      expect(outcome.result.request.targetMode).toBe("difficulty");
      expect(roller).toHaveBeenCalledTimes(1);

      expect(
        resolveCharacterSkillCheck(expertiseRequest, () => 10).request
          .expertiseUntrainedAdjudication,
      ).toEqual(expertiseRequest.expertiseUntrainedAdjudication);
    },
  );

  it("rejects untrained Expertise without approval or task context before rolling", () => {
    const roller = vi.fn(() => 10);

    expect(() =>
      resolveCharacterSkillCheckOutcome(
        untrainedExpertiseRequest({
          expertiseUntrainedAdjudication: {
            taskContext: " ",
            gmApproved: true,
          },
        }),
        roller,
      ),
    ).toThrow("task context");
    expect(() =>
      resolveCharacterSkillCheckOutcome(
        untrainedExpertiseRequest({
          expertiseUntrainedAdjudication: {
            taskContext: "Identificar um fato científico comum",
            gmApproved: false,
          },
        }),
        roller,
      ),
    ).toThrow("GM approval");
    expect(roller).not.toHaveBeenCalled();
  });

  it.each([9, 16])("rejects untrained Expertise at DC %i", (dc) => {
    const roller = vi.fn(() => 10);

    expect(() =>
      resolveCharacterSkillCheckOutcome(
        untrainedExpertiseRequest({
          target: { label: `CD ${dc}`, value: dc, kind: "cd" },
        }),
        roller,
      ),
    ).toThrow("DC from 10 to 15");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects the untrained Expertise adjudication for unrelated skills or targets", () => {
    const roller = vi.fn(() => 10);

    expect(() =>
      resolveCharacterSkillCheckOutcome(
        untrainedExpertiseRequest({
          skillId: request.skillId,
          skills: request.skills,
        }),
        roller,
      ),
    ).toThrow("only valid for an untrained Expertise specialization");
    expect(() =>
      resolveCharacterSkillCheckOutcome(
        untrainedExpertiseRequest({ targetMode: "passive-opposition" }),
        roller,
      ),
    ).toThrow("difficulty target");
    expect(() =>
      resolveCharacterSkillCheckOutcome(
        untrainedExpertiseRequest({
          skills: [
            { ...untrainedExpertiseRequest().skills[0], specialization: " " },
          ],
        }),
        roller,
      ),
    ).toThrow("only valid for an untrained Expertise specialization");
    expect(roller).not.toHaveBeenCalled();
  });

  it.each([
    ["UNKNOWN", "skill not found: UNKNOWN"],
    ["INVESTIGACAO", "attribute not found: INT"],
  ])("rejects missing references: %s", (skillId, message) => {
    const missingAttribute = skillId === "INVESTIGACAO";
    const invalidRequest = missingAttribute
      ? { ...request, attributes: [] }
      : { ...request, skillId, skills: [] };

    expect(() => resolveCharacterSkillCheck(invalidRequest, () => 10)).toThrow(
      message,
    );
  });

  it("rejects non-finite character values before rolling", () => {
    const roller = vi.fn(() => 10);

    expect(() =>
      resolveCharacterSkillCheck(
        {
          ...request,
          skills: [{ ...request.skills[0], value: Number.NaN }],
        },
        roller,
      ),
    ).toThrow("skill value must be finite");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects an invalid circumstance before rolling", () => {
    const roller = vi.fn(() => 10);

    expect(() =>
      resolveCharacterSkillCheck(
        { ...request, modifiers: [{ label: "", value: 1 }] },
        roller,
      ),
    ).toThrow("modifier label must be a non-empty string");
    expect(roller).not.toHaveBeenCalled();
  });

  it("does not mutate skills, attributes or modifiers", () => {
    const original = structuredClone(request);

    resolveCharacterSkillCheck(request, () => 7);

    expect(request).toEqual(original);
  });

  it("projects weakened ability and skill ranks before rolling", () => {
    let session = createSessionState();
    session = applySessionEvent(session, {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "weak-int",
        participantId: "hero-1",
        traitId: "INT",
        points: 2,
        maximum: 5,
      },
    }).state;
    session = applySessionEvent(session, {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "weak-investigacao",
        participantId: "hero-1",
        traitId: "INVESTIGACAO",
        points: 1,
        maximum: 5,
      },
    }).state;

    const attributes = [{ ...request.attributes[0], bonus: 2 }];
    const projected = getCharacterSkillCheckModifiers({
      skill: request.skills[0],
      attributes,
      session,
      participantId: "hero-1",
    });

    expect(projected).toEqual([
      { label: "Intelecto", value: 4 },
      { label: "Investigação", value: 3 },
      { label: "Outros", value: 1 },
    ]);

    const result = resolveCharacterSkillCheck(
      { ...request, attributes, session, participantId: "hero-1" },
      () => 7,
    );

    expect(result.skill.check.total).toBe(17);
  });

  it("projects the explicit Perception condition scope into a session skill check", () => {
    let session = createSessionState();
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "perception-disabled-1",
        participantId: "hero-1",
        conditionId: "perception-disabled",
        label: "Perception Disabled",
        components: ["check"],
      },
    }).state;
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "impaired-1",
        participantId: "hero-1",
        conditionId: "impaired",
        label: "Impaired",
        components: ["check"],
      },
    }).state;

    const perceptionRequest: CharacterSkillCheckRequest = {
      ...request,
      skillId: "PERCEPCAO",
      skills: [
        {
          id: "PERCEPCAO",
          name: "Percepção",
          attribute: "PRO",
          value: 4,
          onlyTrained: false,
        },
      ],
      attributes: [
        {
          id: "PRO",
          name: "Presença",
          abbreviation: "PRO",
          color: "violet",
          value: 3,
          type: "attribute",
        },
      ],
      modifiers: [],
      session,
      participantId: "hero-1",
      checkTrait: "perception",
    };

    const result = resolveCharacterSkillCheck(perceptionRequest, () => 10);
    expect(result.skill.check.request.checkTrait).toBe("perception");
    expect(result.skill.check.request.modifiers).toContainEqual({
      label: "Perception Disabled",
      value: -5,
    });
  });

  it("returns automatic failure before rolling when the skill ability is absent", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
      absentAbilities: ["INT"],
    }).state;
    const before = structuredClone(session);
    const roller = vi.fn(() => 20);

    const result = resolveCharacterSkillCheckOutcome(
      { ...request, session, participantId: "hero-1" },
      roller,
    );

    expect(result).toMatchObject({
      kind: "automatic-failure",
      requiredAbilityId: "INT",
      outcome: "failure",
      skill: { skillId: "INVESTIGACAO" },
    });
    expect(result).not.toHaveProperty("d20");
    expect(roller).not.toHaveBeenCalled();
    expect(session).toEqual(before);
  });

  it("delegates to the legacy resolver when the required ability is available", () => {
    const roller = vi.fn(() => 7);

    const result = resolveCharacterSkillCheckOutcome(request, roller);

    expect(result.kind).toBe("resolved");
    if (result.kind === "resolved") {
      expect(result.result.skill.check.total).toBe(17);
    }
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("includes negative ability modifier in skill check total", () => {
    const negativeRequest: CharacterSkillCheckRequest = {
      skillId: "ATLETISMO",
      skills: [
        {
          id: "ATLETISMO",
          name: "Atletismo",
          attribute: "FOR",
          value: 0,
          onlyTrained: false,
        },
      ],
      attributes: [
        {
          id: "FOR",
          name: "Força",
          abbreviation: "FOR",
          color: "red",
          value: -2,
          type: "attribute",
        },
      ],
      target: { label: "CD", value: 15, kind: "cd" },
      modifiers: [],
    };

    const roller = vi.fn(() => 10);
    const result = resolveCharacterSkillCheck(negativeRequest, roller);

    // Skill rank (0) + Attribute modifier (-2) + Roll (10) = 8
    expect(result.skill.check.total).toBe(8);
    expect(result.skill.check.modifierTotal).toBe(-2);
    expect(result.skill.check.request.modifiers).toContainEqual({
      label: "Força",
      value: -2,
    });
  });
});

it("lets verified Jack-of-All-Trades use an untrained skill without discarding tools circumstances", () => {
  const input = { ...request,
    skills: [{ ...request.skills[0], value: 0 }],
    modifiers: [{ label: "Sem ferramentas adequadas", value: -5 }],
  };
  const dice = vi.fn(() => 12);
  expect(() => resolveCharacterSkillCheck(input, dice)).toThrow(/training/);
  expect(dice).not.toHaveBeenCalled();
  const resolved = resolveCharacterSkillCheck({ ...input,
    advantages: [{ id: "jack", advantageId: "faz_tudo", ranks: 1 }],
  }, dice);
  expect(resolved.skill.check.total).toBe(11);
  expect(resolved.skill.check.request.modifiers).toContainEqual({
    label: "Sem ferramentas adequadas", value: -5,
  });
  expect(dice).toHaveBeenCalledTimes(1);
});

describe("Memória Eidética (Deluxe p. 135)", () => {
  const eidetic = { id: "memory", advantageId: "memoria_eidetica", ranks: 1 };
  const expertise = untrainedExpertiseRequest({ expertiseUntrainedAdjudication: undefined });
  const answer = {
    ...expertise,
    advantages: [eidetic],
    eideticUse: "answer-from-knowledge",
    target: { label: "CD 25", value: 25, kind: "cd" },
  } satisfies CharacterSkillCheckRequest;

  it("allows difficult knowledge checks without ranks and does not grant +5 for trivia", () => {
    const result = resolveCharacterSkillCheck(answer, () => 18);
    expect(result.skill.check.total).toBe(23);
    expect(result.skill.check.outcome).toBe("failure");
    expect(result.skill.check.request.modifiers.some(({ label }) => label === "Memória Eidética")).toBe(false);
    expect(answer.skills[0].value).toBe(0);
    expect(resolveCharacterSkillCheck({ ...answer, eideticUse: "recall" }, () => 18).skill.check.total).toBe(28);
  });

  it("does not waive unrelated training, trust an absent advantage, or modify ordinary checks", () => {
    const roll = vi.fn(() => 12);
    expect(() => resolveCharacterSkillCheck({ ...answer, advantages: [] }, roll)).toThrow(/exige a vantagem/);
    expect(() => resolveCharacterSkillCheck({ ...answer, advantages: [{ ...eidetic, ranks: 0 }] }, roll)).toThrow(/exige a vantagem/);
    expect(() => resolveCharacterSkillCheck({ ...request, advantages: [eidetic], eideticUse: "answer-from-knowledge" }, roll)).toThrow(/especialização/);
    expect(() => resolveCharacterSkillCheck({
      ...request,
      skills: [{ ...request.skills[0], value: 0 }],
      advantages: [eidetic], eideticUse: "recall",
    }, roll)).toThrow(/training/);
    expect(() => resolveCharacterSkillCheck({ ...answer, targetMode: "passive-opposition" }, roll)).toThrow(/Classe de Dificuldade/);
    expect(() => resolveCharacterSkillCheck({ ...answer, expertiseUntrainedAdjudication: { taskContext: "...", gmApproved: true } }, roll)).toThrow(/apenas um fundamento/);
    expect(roll).not.toHaveBeenCalled();
    const normal = resolveCharacterSkillCheck({ ...request, advantages: [eidetic] }, roll);
    expect(normal.skill.check.request.modifiers.some(({ label }) => label === "Memória Eidética")).toBe(false);
  });
});

describe("Segunda Chance (Deluxe p. 139)", () => {
  const chance = { id: "chance", advantageId: "segunda_chance", ranks: 1,
    secondChanceFocuses: [{ kind: "skill" as const, skillId: request.skillId }] };
  const trial = { ...request, target: { ...request.target, value: 22 },
    advantages: [chance], useSecondChance: true };

  it("tries the exact failed roll again once and keeps the best, even when both fail", () => {
    const dice = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(2);
    const result = resolveCharacterSkillCheck(trial, dice);
    expect(result.secondChance).toEqual({ first: 20, second: 12 });
    expect(result.skill.check).toMatchObject({ total: 20, outcome: "failure" });
    expect(dice).toHaveBeenCalledTimes(2);
    const victory = resolveCharacterSkillCheck(trial, vi.fn().mockReturnValueOnce(2).mockReturnValueOnce(15));
    expect(victory.skill.check).toMatchObject({ total: 25, outcome: "success" });
  });

  it("never rerolls a successful or non-opted check and rejects a wrong focus before rolling", () => {
    const roller = vi.fn(() => 15);
    expect(resolveCharacterSkillCheck(trial, roller).secondChance).toBeUndefined();
    expect(roller).toHaveBeenCalledTimes(1);
    const ordinary = vi.fn(() => 1);
    expect(resolveCharacterSkillCheck({ ...trial, useSecondChance: false }, ordinary).secondChance).toBeUndefined();
    expect(ordinary).toHaveBeenCalledTimes(1);
    const wrong = vi.fn();
    expect(() => resolveCharacterSkillCheck({ ...trial, advantages: [{ ...chance, secondChanceFocuses: [
      { kind: "skill", skillId: "INTUICAO" },
    ] }] }, wrong)).toThrow(/precisa estar definida/);
    expect(wrong).not.toHaveBeenCalled();
  });
});
