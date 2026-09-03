import { describe, expect, it, vi } from "vitest";

import { resolveCharacterComparativeSkillCheck } from "./resolve-character-comparative";
import type { CharacterComparativeSkillCheckRequest } from "./types";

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
        first: { ...request.first, skill: { ...request.first.skill, value: undefined } },
        second: { ...request.second, skill: { ...request.second.skill, value: 0 } },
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
