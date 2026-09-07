import { describe, expect, it, vi } from "vitest";

import {
  resolveCharacterComparativeSkillCheck,
  resolveCharacterComparativeSkillCheckOutcome,
} from "./resolve-character-comparative";
import type { CharacterComparativeSkillCheckRequest } from "./types";
import { applySessionEvent, createSessionState } from "../../session-state";

const request: CharacterComparativeSkillCheckRequest = {
  first: {
    actorId: "hero-1",
    label: "Força do herói",
    skill: {
      id: "ATLETISMO",
      name: "Atletismo",
      attribute: "FOR",
      value: 5,
    },
  },
  second: {
    actorId: "rival-1",
    label: "Força do rival",
    skill: {
      id: "ATLETISMO",
      name: "Atletismo",
      attribute: "FOR",
      value: 3,
    },
  },
};

describe("resolveCharacterComparativeSkillCheck", () => {
  it("compares skill ranks and preserves participant identity", () => {
    const roller = vi.fn(() => 10);

    const result = resolveCharacterComparativeSkillCheck(request, roller);

    expect(roller).not.toHaveBeenCalled();
    expect(result).toEqual({
      request,
      first: { actorId: "hero-1", skillId: "ATLETISMO", rank: 5 },
      second: { actorId: "rival-1", skillId: "ATLETISMO", rank: 3 },
      winner: "first",
    });
  });

  it("delegates equal ranks to one d20 per participant", () => {
    const result = resolveCharacterComparativeSkillCheck(
      {
        ...request,
        second: {
          ...request.second,
          skill: { ...request.second.skill, value: 5 },
        },
      },
      vi.fn().mockReturnValueOnce(7).mockReturnValueOnce(12),
    );

    expect(result.winner).toBe("second");
    expect(result.tieBreak).toEqual({
      firstD20: 7,
      secondD20: 12,
      winner: "second",
    });
  });

  it("treats an omitted rank as zero", () => {
    const result = resolveCharacterComparativeSkillCheck(
      {
        ...request,
        first: {
          ...request.first,
          skill: { ...request.first.skill, value: undefined },
        },
        second: {
          ...request.second,
          skill: { ...request.second.skill, value: 0 },
        },
      },
      () => 10,
    );

    expect(result.first.rank).toBe(0);
    expect(result.second.rank).toBe(0);
    expect(result.winner).toBe("tie");
  });

  it("rejects invalid participant data before rolling", () => {
    const roller = vi.fn(() => 10);

    expect(() =>
      resolveCharacterComparativeSkillCheck(
        {
          ...request,
          first: {
            ...request.first,
            skill: { ...request.first.skill, value: 2.5 },
          },
        },
        roller,
      ),
    ).toThrow("comparative skill rank must be a non-negative integer");
    expect(roller).not.toHaveBeenCalled();
  });

  it("does not mutate participants or skills", () => {
    const before = structuredClone(request);

    resolveCharacterComparativeSkillCheck(request, () => 10);

    expect(request).toEqual(before);
  });
});

function sessionWithAbsentStrength(participantId: string) {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId,
    kind: "character",
    absentAbilities: ["FOR"],
  }).state;
}

describe("resolveCharacterComparativeSkillCheckOutcome", () => {
  it("reports the first side as an automatic failure", () => {
    const roller = vi.fn(() => 10);
    const result = resolveCharacterComparativeSkillCheckOutcome(
      {
        ...request,
        first: {
          ...request.first,
          session: sessionWithAbsentStrength("hero-1"),
        },
      },
      roller,
    );

    expect(result.kind).toBe("automatic-failure");
    if (result.kind !== "automatic-failure") return;

    expect(result.winner).toBe("second");
    expect(result.failures).toEqual([
      expect.objectContaining({
        side: "first",
        actorId: "hero-1",
        skillId: "ATLETISMO",
        requiredAbilityId: "FOR",
        outcome: "failure",
      }),
    ]);
    expect(result).not.toHaveProperty("result");
    expect(roller).not.toHaveBeenCalled();
  });

  it("reports the second side as an automatic failure", () => {
    const result = resolveCharacterComparativeSkillCheckOutcome(
      {
        ...request,
        second: {
          ...request.second,
          session: sessionWithAbsentStrength("rival-1"),
        },
      },
      () => 10,
    );

    expect(result.kind).toBe("automatic-failure");
    if (result.kind !== "automatic-failure") return;

    expect(result.winner).toBe("first");
    expect(result.failures[0]).toMatchObject({
      side: "second",
      actorId: "rival-1",
      requiredAbilityId: "FOR",
    });
  });

  it("reports no winner when both comparative sides are absent", () => {
    const roller = vi.fn(() => 10);
    const result = resolveCharacterComparativeSkillCheckOutcome(
      {
        first: {
          ...request.first,
          session: sessionWithAbsentStrength("hero-1"),
        },
        second: {
          ...request.second,
          session: sessionWithAbsentStrength("rival-1"),
        },
      },
      roller,
    );

    expect(result.kind).toBe("automatic-failure");
    if (result.kind !== "automatic-failure") return;

    expect(result.winner).toBe("none");
    expect(result.failures.map(({ side }) => side)).toEqual([
      "first",
      "second",
    ]);
    expect(roller).not.toHaveBeenCalled();
  });

  it("delegates eligible comparisons and preserves the tie-break", () => {
    const roller = vi.fn().mockReturnValueOnce(7).mockReturnValueOnce(12);
    const result = resolveCharacterComparativeSkillCheckOutcome(
      {
        ...request,
        second: {
          ...request.second,
          skill: { ...request.second.skill, value: 5 },
        },
      },
      roller,
    );

    expect(result.kind).toBe("resolved");
    if (result.kind !== "resolved") return;

    expect(result.result.winner).toBe("second");
    expect(result.result.tieBreak).toEqual({
      firstD20: 7,
      secondD20: 12,
      winner: "second",
    });
    expect(roller).toHaveBeenCalledTimes(2);
  });
});
