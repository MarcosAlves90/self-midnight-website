import { describe, expect, it } from "vitest";

import { applySessionEvent, createSessionState } from "../../session-state";
import { resolveCharacterComparativeSkillCheck } from "./resolve-character-comparative";
import { resolveOpposedCharacterSkillCheck } from "./resolve-opposed-character-skill";
import { resolveCharacterTeamworkCheck } from "./resolve-character-teamwork";

const skill = {
  id: "INVESTIGACAO",
  name: "Investigação",
  attribute: "INT",
  value: 4,
  others: 0,
  onlyTrained: true,
};

const attributes = [
  {
    id: "INT",
    name: "Intelecto",
    abbreviation: "INT",
    color: "blue",
    value: 3,
    type: "attribute" as const,
  },
];

function sessionWithWeakTrait(participantId: string, traitId: string) {
  return applySessionEvent(createSessionState(), {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id: `weak-${participantId}`,
      participantId,
      traitId,
      points: 2,
      maximum: 5,
    },
  }).state;
}

describe("weakened trait skill resolutions", () => {
  it("projects the weakened ability into teamwork and opposed checks", () => {
    const session = sessionWithWeakTrait("hero-1", "INT");
    const participant = {
      actorId: "hero-1",
      label: "Herói",
      skill,
      attributes,
      session,
    };
    const opponent = {
      actorId: "villain-1",
      label: "Vilão",
      skill,
      attributes,
    };

    const teamwork = resolveCharacterTeamworkCheck(
      {
        leader: participant,
        helpers: [opponent],
        target: { label: "CD", value: 15, kind: "cd" },
      },
      () => 10,
    );
    const opposed = resolveOpposedCharacterSkillCheck(
      { first: participant, second: opponent },
      () => 10,
    );

    expect(teamwork.leader.check.request.modifiers[0]).toEqual({
      label: "Intelecto",
      value: 1,
    });
    expect(opposed.first.check.request.modifiers[0]).toEqual({
      label: "Intelecto",
      value: 1,
    });
  });

  it("projects the weakened skill into comparative checks", () => {
    const result = resolveCharacterComparativeSkillCheck({
      first: {
        actorId: "hero-1",
        label: "Herói",
        skill,
        session: sessionWithWeakTrait("hero-1", "INVESTIGACAO"),
      },
      second: {
        actorId: "villain-1",
        label: "Vilão",
        skill,
      },
    });

    expect(result.first.rank).toBe(2);
    expect(result.second.rank).toBe(4);
  });
});
