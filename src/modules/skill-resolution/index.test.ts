import { describe, expect, it } from "vitest";

import { resolveCharacterSkillCheck, resolveSkillCheck } from ".";
import type { CharacterSkillCheckRequest, SkillCheckRequest } from ".";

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

    expect(resolveCharacterSkillCheck(request, () => 10).skill.check.total).toBe(
      15,
    );
  });
});
