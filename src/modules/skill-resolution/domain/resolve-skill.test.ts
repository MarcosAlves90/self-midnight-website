import { describe, expect, it, vi } from "vitest";

import {
  resolveRoutineSkillCheck,
  resolveSkillCheck,
} from "./resolve-skill";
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

  it("resolves routine checks as if the d20 were 10", () => {
    const result = resolveRoutineSkillCheck(skillCheck);

    expect(result.mode).toBe("routine");
    expect(result.check.request.d20).toBe(10);
    expect(result.check.total).toBe(13);
    expect(result.check.margin).toBe(-2);
    expect(result.check.outcome).toBe("failure");
    expect(result.check.naturalResult).toBe("none");
  });

  it("keeps the regular roll available when routine is insufficient", () => {
    const result = resolveSkillCheck(skillCheck, () => 20);

    expect(result.check.request.d20).toBe(20);
    expect(result.check.outcome).toBe("success");
  });

  it("does not mutate the routine request", () => {
    const before = structuredClone(skillCheck);

    resolveRoutineSkillCheck(skillCheck);

    expect(skillCheck).toEqual(before);
  });
});
