import { describe, expect, it } from "vitest";

import { resolveSkillCheck } from ".";
import type { SkillCheckRequest } from ".";

describe("skill-resolution public API", () => {
  it("exports the skill adapter and types from the module boundary", () => {
    const request: SkillCheckRequest = {
      skillId: "PERCEPCAO",
      modifiers: [{ label: "Percepção", value: 4 }],
      target: { label: "CD", value: 15, kind: "cd" },
    };

    expect(resolveSkillCheck(request, () => 11).check.outcome).toBe("success");
  });
});
