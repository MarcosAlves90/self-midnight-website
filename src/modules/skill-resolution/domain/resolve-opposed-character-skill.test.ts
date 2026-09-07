import { describe, expect, it, vi } from "vitest";

import {
  resolveOpposedCharacterSkillCheck,
  resolveOpposedCharacterSkillCheckOutcome,
} from "./resolve-opposed-character-skill";
import type { CharacterOpposedSkillCheckRequest } from "./types";
import { applySessionEvent, createSessionState } from "../../session-state";

const request: CharacterOpposedSkillCheckRequest = {
  first: {
    actorId: "hero-1",
    label: "Furtividade de Heroína",
    skill: {
      id: "FURTIVIDADE",
      name: "Furtividade",
      attribute: "AGI",
      value: 4,
      others: 0,
    },
    attributes: [
      {
        id: "AGI",
        name: "Agilidade",
        abbreviation: "AGI",
        color: "amber",
        value: 3,
        type: "attribute",
      },
    ],
    modifiers: [{ label: "Escuridão", value: 1 }],
  },
  second: {
    actorId: "villain-1",
    label: "Percepção do Vigia",
    skill: {
      id: "PERCEPCAO",
      name: "Percepção",
      attribute: "PRO",
      value: 2,
      others: 0,
    },
    attributes: [
      {
        id: "PRO",
        name: "Prontidão",
        abbreviation: "PRO",
        color: "indigo",
        value: 2,
        type: "attribute",
      },
    ],
    modifiers: [{ label: "Alerta", value: -1 }],
  },
};

describe("resolveOpposedCharacterSkillCheck", () => {
  it("derives both skill bonuses and preserves actor/skill identity", () => {
    const result = resolveOpposedCharacterSkillCheck(
      request,
      vi.fn().mockReturnValueOnce(8).mockReturnValueOnce(10),
    );

    expect(result.request).toBe(request);
    expect(result.first).toMatchObject({
      actorId: "hero-1",
      skillId: "FURTIVIDADE",
      check: {
        total: 16,
        request: {
          kind: "pericia",
          target: {
            label: "Percepção do Vigia",
            value: 13,
            kind: "cd",
          },
          modifiers: [
            { label: "Agilidade", value: 3 },
            { label: "Furtividade", value: 4 },
            { label: "Escuridão", value: 1 },
          ],
        },
      },
    });
    expect(result.second).toMatchObject({
      actorId: "villain-1",
      skillId: "PERCEPCAO",
      check: { total: 13 },
    });
    expect(result.winner).toBe("first");
  });

  it("delegates complete ties to the core d20 tie-break", () => {
    const equalRequest: CharacterOpposedSkillCheckRequest = {
      first: {
        ...request.first,
        skill: { ...request.first.skill, value: 2, others: 0 },
        attributes: [{ ...request.first.attributes[0], value: 3 }],
        modifiers: [],
      },
      second: {
        ...request.second,
        skill: { ...request.second.skill, value: 3, others: 0 },
        attributes: [{ ...request.second.attributes[0], value: 2 }],
        modifiers: [],
      },
    };
    const roller = vi
      .fn()
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(11);

    const result = resolveOpposedCharacterSkillCheck(equalRequest, roller);

    expect(roller).toHaveBeenCalledTimes(3);
    expect(result.winner).toBe("second");
    expect(result.tieBreak).toEqual({ d20: 11, winner: "second" });
  });

  it("projects a scoped condition through the opposed skill adapter", () => {
    let session = createSessionState();
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "perception-disabled-1",
        participantId: "villain-1",
        conditionId: "perception-disabled",
        label: "Perception Disabled",
        components: ["check"],
      },
    }).state;

    const result = resolveOpposedCharacterSkillCheck(
      {
        ...request,
        second: { ...request.second, session, checkTrait: "perception" },
      },
      () => 10,
    );

    expect(result.second.check.request.checkTrait).toBe("perception");
    expect(result.second.check.request.modifiers).toContainEqual({
      label: "Perception Disabled",
      value: -5,
    });
  });

  it("rejects an untrained trained-only skill before rolling", () => {
    const roller = vi.fn(() => 10);

    expect(() =>
      resolveOpposedCharacterSkillCheck(
        {
          ...request,
          first: {
            ...request.first,
            skill: { ...request.first.skill, onlyTrained: true, value: 0 },
          },
        },
        roller,
      ),
    ).toThrow("skill requires training");
    expect(roller).not.toHaveBeenCalled();
  });

  it("does not mutate either side or their nested character data", () => {
    const before = structuredClone(request);

    resolveOpposedCharacterSkillCheck(request, () => 10);

    expect(request).toEqual(before);
  });

  it("returns the second winner when the first ability is absent", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
      absentAbilities: ["AGI"],
    }).state;
    const roller = vi.fn(() => 10);

    const result = resolveOpposedCharacterSkillCheckOutcome(
      { ...request, first: { ...request.first, session } },
      roller,
    );

    expect(result).toMatchObject({
      kind: "automatic-failure",
      winner: "second",
      failures: [
        {
          side: "first",
          actorId: "hero-1",
          skillId: "FURTIVIDADE",
          requiredAbilityId: "AGI",
          outcome: "failure",
        },
      ],
    });
    expect(result).not.toHaveProperty("result");
    expect(result).not.toHaveProperty("d20");
    expect(roller).not.toHaveBeenCalled();
  });

  it("returns the first winner when the second ability is absent", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "villain-1",
      kind: "character",
      absentAbilities: ["PRO"],
    }).state;
    const roller = vi.fn(() => 10);

    const result = resolveOpposedCharacterSkillCheckOutcome(
      { ...request, second: { ...request.second, session } },
      roller,
    );

    expect(result).toMatchObject({
      kind: "automatic-failure",
      winner: "first",
      failures: [
        {
          side: "second",
          actorId: "villain-1",
          skillId: "PERCEPCAO",
          requiredAbilityId: "PRO",
          outcome: "failure",
        },
      ],
    });
    expect(roller).not.toHaveBeenCalled();
  });

  it("returns no numeric winner when both abilities are absent", () => {
    const firstSession = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
      absentAbilities: ["AGI"],
    }).state;
    const secondSession = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "villain-1",
      kind: "character",
      absentAbilities: ["PRO"],
    }).state;
    const roller = vi.fn(() => 10);

    const result = resolveOpposedCharacterSkillCheckOutcome(
      {
        ...request,
        first: { ...request.first, session: firstSession },
        second: { ...request.second, session: secondSession },
      },
      roller,
    );

    expect(result).toMatchObject({
      kind: "automatic-failure",
      winner: "none",
      failures: [
        { side: "first", requiredAbilityId: "AGI" },
        { side: "second", requiredAbilityId: "PRO" },
      ],
    });
    expect(result).not.toHaveProperty("result");
    expect(roller).not.toHaveBeenCalled();
  });

  it("delegates the eligible opposed check to the legacy resolver", () => {
    const roller = vi.fn().mockReturnValueOnce(8).mockReturnValueOnce(10);

    const result = resolveOpposedCharacterSkillCheckOutcome(request, roller);

    expect(result).toMatchObject({
      kind: "resolved",
      result: { winner: "first" },
    });
    expect(roller).toHaveBeenCalledTimes(2);
  });
});
