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

    const projected = getCharacterSkillCheckModifiers({
      skill: request.skills[0],
      attributes: request.attributes,
      session,
      participantId: "hero-1",
    });

    expect(projected).toEqual([
      { label: "Intelecto", value: 2 },
      { label: "Investigação", value: 3 },
      { label: "Outros", value: 1 },
    ]);

    const result = resolveCharacterSkillCheck(
      { ...request, session, participantId: "hero-1" },
      () => 7,
    );

    expect(result.skill.check.total).toBe(15);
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
});
