import { describe, expect, it, vi } from "vitest";

import { resolveSkillCheck } from "./resolve-skill";
import type { SkillCheckRequest } from "./types";

const skillCheck: SkillCheckRequest = {
  skillId: "INVESTIGACAO",
  modifiers: [
    { label: "Investigação", value: 5 },
    { label: "Circunstância", value: -2 },
  ],
  target: { label: "CD", value: 15, kind: "cd" },
};

describe("resolveSkillCheck", () => {
  it("resolves a skill check through the shared check engine", () => {
    const result = resolveSkillCheck(skillCheck, () => 12);

    expect(result.request).toEqual(skillCheck);
    expect(result.check.request.kind).toBe("pericia");
    expect(result.check.total).toBe(15);
    expect(result.check.margin).toBe(0);
    expect(result.check.degree).toBe(1);
    expect(result.check.outcome).toBe("success");
  });

  it("preserves a defensive target for opposed skill contexts", () => {
    const result = resolveSkillCheck(
      {
        ...skillCheck,
        target: { label: "Percepção", value: 18, kind: "defesa" },
      },
      () => 10,
    );

    expect(result.check.request.target.kind).toBe("defesa");
    expect(result.check.outcome).toBe("failure");
  });

  it("does not mutate the request or its nested collections", () => {
    const request = structuredClone(skillCheck);

    resolveSkillCheck(request, () => 12);

    expect(request).toEqual(skillCheck);
  });

  it.each([
    ["", "skill id must not be empty"],
    ["   ", "skill id must not be empty"],
  ])("rejects an invalid skill id: %j", (skillId, message) => {
    const roller = vi.fn(() => 10);

    expect(() =>
      resolveSkillCheck({ ...skillCheck, skillId }, roller),
    ).toThrow(message);
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects malformed request fields before rolling", () => {
    const roller = vi.fn(() => 10);

    expect(() =>
      resolveSkillCheck(
        {
          skillId: "FURTIVIDADE",
          modifiers: [{ label: "", value: 2 }],
          target: skillCheck.target,
        },
        roller,
      ),
    ).toThrow("modifier label must be a non-empty string");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects a non-function roller before executing it", () => {
    expect(() =>
      resolveSkillCheck(skillCheck, "not-a-roller" as never),
    ).toThrow("roller must be a function");
  });
});
