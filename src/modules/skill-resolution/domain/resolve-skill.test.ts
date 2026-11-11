import { describe, expect, it, vi } from "vitest";

import {
  resolveChooseOneSkillCheck,
  resolveChooseTwentySkillCheck,
  resolveRoutineSkillCheck,
  resolveSkillCheck,
  resolveSkillMasteryCheck,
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

    expect(() => resolveSkillCheck({ ...skillCheck, skillId }, roller)).toThrow(
      message,
    );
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

  it("allows choosing one when the bonus reaches target minus one", () => {
    const result = resolveChooseOneSkillCheck({
      ...skillCheck,
      modifiers: [{ label: "Bônus", value: 14 }],
      target: { label: "CD", value: 15, kind: "cd" },
    });

    expect(result.mode).toBe("choose-one");
    expect(result.check.request.d20).toBe(1);
    expect(result.check.total).toBe(15);
    expect(result.check.outcome).toBe("success");
  });

  it("rejects choosing one when the total bonus is insufficient", () => {
    expect(() =>
      resolveChooseOneSkillCheck({
        ...skillCheck,
        modifiers: [{ label: "Bônus", value: 13 }],
        target: { label: "CD", value: 15, kind: "cd" },
      }),
    ).toThrow("choose one requires total bonus of at least target minus one");
  });

  it("chooses twenty without consulting randomness", () => {
    const random = vi.spyOn(Math, "random");

    const result = resolveChooseTwentySkillCheck(skillCheck);

    expect(random).not.toHaveBeenCalled();
    expect(result.mode).toBe("choose-twenty");
    expect(result.check.request.d20).toBe(20);
    expect(result.check.total).toBe(23);

    random.mockRestore();
  });

  it("does not mutate fixed-check requests", () => {
    const before = structuredClone(skillCheck);

    resolveChooseOneSkillCheck({
      ...skillCheck,
      modifiers: [{ label: "Bônus", value: 14 }],
      target: { label: "CD", value: 15, kind: "cd" },
    });
    resolveChooseTwentySkillCheck(skillCheck);

    expect(skillCheck).toEqual(before);
  });

  it("allows routine checks for an explicitly mastered skill", () => {
    const result = resolveSkillMasteryCheck({
      skill: skillCheck,
      masteredSkillIds: ["INVESTIGACAO"],
    });

    expect(result.mode).toBe("skill-mastery");
    expect(result.check.request.d20).toBe(10);
    expect(result.check.total).toBe(13);
  });

  it("rejects a skill that is not mastered", () => {
    expect(() =>
      resolveSkillMasteryCheck({
        skill: skillCheck,
        masteredSkillIds: ["PERCEPCAO"],
      }),
    ).toThrow("skill is not mastered: INVESTIGACAO");
  });

  it("rejects a malformed mastery skill before reading its id", () => {
    expect(() =>
      resolveSkillMasteryCheck({
        skill: null as never,
        masteredSkillIds: [],
      }),
    ).toThrow("skill mastery skill must be an object");
  });

  it("does not mutate mastery policy or skill data", () => {
    const request = {
      skill: structuredClone(skillCheck),
      masteredSkillIds: ["INVESTIGACAO"],
    };
    const before = structuredClone(request);

    resolveSkillMasteryCheck(request);

    expect(request).toEqual(before);
  });
});
