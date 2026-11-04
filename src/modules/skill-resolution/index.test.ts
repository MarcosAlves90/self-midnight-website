import { describe, expect, it } from "vitest";

import {
  getCharacterSkillCheckModifiers,
  resolveChooseOneSkillCheck,
  resolveChooseTwentySkillCheck,
  resolveCharacterChooseOneSkillCheck,
  resolveCharacterChooseOneSkillCheckOutcome,
  resolveCharacterChooseTwentySkillCheck,
  resolveCharacterChooseTwentySkillCheckOutcome,
  resolveCharacterComparativeSkillCheck,
  resolveCharacterComparativeSkillCheckOutcome,
  resolveCharacterSkillCheck,
  resolveCharacterSkillCheckOutcome,
  resolveCharacterSkillMasteryCheckOutcome,
  resolveCharacterSkillMasteryCheck,
  resolveCharacterRoutineSkillCheck,
  resolveCharacterRoutineSkillCheckOutcome,
  resolveCharacterTeamworkCheck,
  resolveCharacterTeamworkCheckOutcome,
  resolveOpposedCharacterSkillCheck,
  resolveOpposedCharacterSkillCheckOutcome,
  resolveRoutineSkillCheck,
  resolveSkillMasteryCheck,
  resolveSkillCheck,
} from ".";
import { applySessionEvent, createSessionState } from "../session-state";
import type {
  CharacterSkillCheckRequest,
  CharacterSkillMasteryCheckRequest,
  CharacterComparativeSkillCheckRequest,
  CharacterTeamworkCheckRequest,
  SkillCheckRequest,
  SkillMasteryCheckRequest,
} from ".";

describe("skill-resolution public API", () => {
  it("exports the skill adapter and types from the module boundary", () => {
    const request: SkillCheckRequest = {
      skillId: "PERCEPCAO",
      modifiers: [{ label: "Percepção", value: 4 }],
      target: { label: "CD", value: 15, kind: "cd" },
    };

    expect(resolveSkillCheck(request, () => 11).check.outcome).toBe("success");
  });

  it("exports the character-backed adapter from the module boundary", () => {
    const request: CharacterSkillCheckRequest = {
      skillId: "ATLETISMO",
      skills: [
        {
          id: "ATLETISMO",
          name: "Atletismo",
          attribute: "FOR",
          value: 2,
        },
      ],
      attributes: [
        {
          id: "FOR",
          name: "Força",
          abbreviation: "FOR",
          color: "red",
          value: 3,
          type: "attribute",
        },
      ],
      target: { label: "CD", value: 15, kind: "cd" },
    };

    expect(
      resolveCharacterSkillCheck(request, () => 10).skill.check.total,
    ).toBe(15);
    expect(resolveCharacterSkillCheckOutcome(request, () => 10).kind).toBe(
      "resolved",
    );
  });

  it("exports the shared modifier projection", () => {
    expect(
      getCharacterSkillCheckModifiers({
        skill: {
          id: "FURTIVIDADE",
          name: "Furtividade",
          attribute: "AGI",
          value: 2,
          others: 1,
        },
        attributes: [
          {
            id: "AGI",
            name: "Agilidade",
            abbreviation: "AGI",
            color: "amber",
            value: 4,
            type: "attribute",
          },
        ],
      }),
    ).toEqual([
      { label: "Agilidade", value: 4 },
      { label: "Furtividade", value: 2 },
      { label: "Outros", value: 1 },
    ]);
  });

  it("exports the routine skill check from the module boundary", () => {
    const request: SkillCheckRequest = {
      skillId: "PERCEPCAO",
      modifiers: [{ label: "Percepção", value: 5 }],
      target: { label: "CD", value: 15, kind: "cd" },
    };

    expect(resolveRoutineSkillCheck(request).mode).toBe("routine");
    expect(resolveRoutineSkillCheck(request).check.request.d20).toBe(10);
  });

  it("exports fixed character skill outcome adapters", () => {
    const request: CharacterSkillCheckRequest = {
      skillId: "INVESTIGACAO",
      skills: [
        {
          id: "INVESTIGACAO",
          name: "Investigação",
          attribute: "INT",
          value: 4,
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
      session: applySessionEvent(createSessionState(), {
        type: "register-participant",
        participantId: "hero-1",
        kind: "character",
        absentAbilities: ["INT"],
      }).state,
      participantId: "hero-1",
    };

    expect(resolveCharacterRoutineSkillCheckOutcome(request).kind).toBe(
      "automatic-failure",
    );
    expect(resolveCharacterChooseOneSkillCheckOutcome(request).kind).toBe(
      "automatic-failure",
    );
    expect(resolveCharacterChooseTwentySkillCheckOutcome(request).kind).toBe(
      "automatic-failure",
    );
  });

  it("exports the character opposed adapter from the module boundary", () => {
    const side = {
      actorId: "hero-1",
      label: "Furtividade",
      skill: {
        id: "FURTIVIDADE",
        name: "Furtividade",
        attribute: "AGI",
        value: 2,
      },
      attributes: [
        {
          id: "AGI",
          name: "Agilidade",
          abbreviation: "AGI",
          color: "amber",
          value: 3,
          type: "attribute" as const,
        },
      ],
    };

    const result = resolveOpposedCharacterSkillCheck(
      { first: side, second: { ...side, actorId: "villain-1" } },
      () => 10,
    );

    expect(result.first.actorId).toBe("hero-1");
    expect(result.second.skillId).toBe("FURTIVIDADE");
  });

  it("exports the opposed absent ability outcome adapter", () => {
    const side = {
      actorId: "hero-1",
      label: "Furtividade",
      skill: {
        id: "FURTIVIDADE",
        name: "Furtividade",
        attribute: "AGI",
        value: 2,
      },
      attributes: [
        {
          id: "AGI",
          name: "Agilidade",
          abbreviation: "AGI",
          color: "amber",
          value: 3,
          type: "attribute" as const,
        },
      ],
    };
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
      absentAbilities: ["AGI"],
    }).state;

    expect(
      resolveOpposedCharacterSkillCheckOutcome(
        {
          first: { ...side, session },
          second: { ...side, actorId: "villain-1" },
        },
        () => 10,
      ),
    ).toMatchObject({ kind: "automatic-failure", winner: "second" });
  });

  it("exports the character teamwork adapter from the module boundary", () => {
    const participant = {
      actorId: "hero-1",
      label: "Furtividade",
      skill: {
        id: "FURTIVIDADE",
        name: "Furtividade",
        attribute: "AGI",
        value: 2,
      },
      attributes: [
        {
          id: "AGI",
          name: "Agilidade",
          abbreviation: "AGI",
          color: "amber",
          value: 3,
          type: "attribute" as const,
        },
      ],
    };
    const request: CharacterTeamworkCheckRequest = {
      leader: participant,
      helpers: [],
      target: { label: "CD", value: 15, kind: "cd" },
    };

    expect(resolveCharacterTeamworkCheck(request, () => 10)).toMatchObject({
      leader: { skillId: "FURTIVIDADE" },
      effectiveLeader: { skillId: "FURTIVIDADE" },
    });
  });

  it("exports the character teamwork absent ability outcome adapter", () => {
    const participant = {
      actorId: "hero-1",
      label: "Furtividade",
      skill: {
        id: "FURTIVIDADE",
        name: "Furtividade",
        attribute: "AGI",
        value: 2,
      },
      attributes: [
        {
          id: "AGI",
          name: "Agilidade",
          abbreviation: "AGI",
          color: "amber",
          value: 3,
          type: "attribute" as const,
        },
      ],
    };
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
      absentAbilities: ["AGI"],
    }).state;

    expect(
      resolveCharacterTeamworkCheckOutcome(
        {
          leader: { ...participant, session },
          helpers: [],
          target: { label: "CD", value: 15, kind: "cd" },
        },
        () => 10,
      ),
    ).toMatchObject({
      kind: "automatic-failure",
      failures: [
        { role: "leader", actorId: "hero-1", requiredAbilityId: "AGI" },
      ],
    });
  });

  it("exports the character comparative adapter from the module boundary", () => {
    const comparative: CharacterComparativeSkillCheckRequest = {
      first: {
        actorId: "hero-1",
        label: "Força A",
        skill: {
          id: "ATLETISMO",
          name: "Atletismo",
          attribute: "FOR",
          value: 5,
        },
      },
      second: {
        actorId: "rival-1",
        label: "Força B",
        skill: {
          id: "ATLETISMO",
          name: "Atletismo",
          attribute: "FOR",
          value: 4,
        },
      },
    };

    expect(resolveCharacterComparativeSkillCheck(comparative).winner).toBe(
      "first",
    );
  });

  it("exports the character comparative absent ability outcome adapter", () => {
    const comparative: CharacterComparativeSkillCheckRequest = {
      first: {
        actorId: "hero-1",
        label: "Força A",
        skill: {
          id: "ATLETISMO",
          name: "Atletismo",
          attribute: "FOR",
          value: 5,
        },
        session: applySessionEvent(createSessionState(), {
          type: "register-participant",
          participantId: "hero-1",
          kind: "character",
          absentAbilities: ["FOR"],
        }).state,
      },
      second: {
        actorId: "rival-1",
        label: "Força B",
        skill: {
          id: "ATLETISMO",
          name: "Atletismo",
          attribute: "FOR",
          value: 4,
        },
      },
    };

    expect(
      resolveCharacterComparativeSkillCheckOutcome(comparative),
    ).toMatchObject({
      kind: "automatic-failure",
      winner: "second",
      failures: [{ side: "first", requiredAbilityId: "FOR" }],
    });
  });

  it("exports fixed skill check operations from the module boundary", () => {
    const fixed: SkillCheckRequest = {
      skillId: "PERCEPCAO",
      modifiers: [{ label: "Percepção", value: 14 }],
      target: { label: "CD", value: 15, kind: "cd" },
    };

    expect(resolveChooseOneSkillCheck(fixed).check.request.d20).toBe(1);
    expect(resolveChooseTwentySkillCheck(fixed).check.request.d20).toBe(20);
  });

  it("exports fixed character skill operations from the module boundary", () => {
    const character: CharacterSkillCheckRequest = {
      skillId: "ATLETISMO",
      skills: [
        {
          id: "ATLETISMO",
          name: "Atletismo",
          attribute: "FOR",
          value: 14,
        },
      ],
      attributes: [
        {
          id: "FOR",
          name: "Força",
          abbreviation: "FOR",
          color: "red",
          value: 3,
          type: "attribute",
        },
      ],
      target: { label: "CD", value: 18, kind: "cd" },
    };

    expect(resolveCharacterRoutineSkillCheck(character).skill.mode).toBe(
      "routine",
    );
    expect(resolveCharacterChooseOneSkillCheck(character).skill.mode).toBe(
      "choose-one",
    );
    expect(resolveCharacterChooseTwentySkillCheck(character).skill.mode).toBe(
      "choose-twenty",
    );
  });

  it("exports Skill Mastery from the module boundary", () => {
    const request: SkillMasteryCheckRequest = {
      skill: {
        skillId: "PERCEPCAO",
        modifiers: [{ label: "Percepção", value: 5 }],
        target: { label: "CD", value: 15, kind: "cd" },
      },
      masteredSkillIds: ["PERCEPCAO"],
    };

    expect(resolveSkillMasteryCheck(request).mode).toBe("skill-mastery");
  });

  it("exports character Skill Mastery from the module boundary", () => {
    const request: CharacterSkillMasteryCheckRequest = {
      skill: {
        skillId: "ATLETISMO",
        skills: [
          {
            id: "ATLETISMO",
            name: "Atletismo",
            attribute: "FOR",
            value: 2,
          },
        ],
        attributes: [
          {
            id: "FOR",
            name: "Força",
            abbreviation: "FOR",
            color: "red",
            value: 3,
            type: "attribute",
          },
        ],
        target: { label: "CD", value: 15, kind: "cd" },
      },
      masteredSkillIds: ["ATLETISMO"],
    };

    expect(resolveCharacterSkillMasteryCheck(request)).toMatchObject({
      skill: {
        mode: "skill-mastery",
        check: { request: { d20: 10 }, total: 15 },
      },
    });

    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
      absentAbilities: ["FOR"],
    }).state;

    expect(
      resolveCharacterSkillMasteryCheckOutcome({
        ...request,
        skill: { ...request.skill, session, participantId: "hero-1" },
      }),
    ).toMatchObject({
      kind: "automatic-failure",
      mode: "skill-mastery",
      requiredAbilityId: "FOR",
    });
  });
});
