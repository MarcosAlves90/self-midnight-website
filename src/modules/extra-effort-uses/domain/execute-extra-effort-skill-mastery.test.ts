import { describe, expect, it } from "vitest";

import { applySessionEvent, createSessionState } from "../../session-state";
import type { SessionState } from "../../session-state";
import { executeExtraEffortSkillMastery } from "./execute-extra-effort-skill-mastery";
import type { ExtraEffortSkillMasteryRequest } from "./types";

const request: ExtraEffortSkillMasteryRequest = {
  extraEffort: {
    participantId: "hero-1",
    turnKey: "round-1:hero-1",
    checkKind: "pericia",
    mode: "circumstance",
  },
  participantId: "hero-1",
  skill: {
    skill: {
      skillId: "INVESTIGACAO",
      skills: [
        {
          id: "INVESTIGACAO",
          name: "Investigação",
          attribute: "INT",
          value: 4,
          others: 1,
          onlyTrained: true,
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
      target: { label: "CD", value: 20, kind: "cd" },
    },
    masteredSkillIds: ["INVESTIGACAO"],
  },
};

function sessionWithHero(): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "record-damage",
    participantId: "hero-1",
    amount: 1,
  }).state;
}

function sessionWithAbsentIntellectHero(): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero-1",
    kind: "character",
    absentAbilities: ["INT"],
  }).state;
}

describe("executeExtraEffortSkillMastery", () => {
  it("adds the extra-effort bonus to a mastered skill check", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);
    const beforeRequest = structuredClone(request);

    const result = executeExtraEffortSkillMastery(session, request);

    if (result.resolution.kind !== "resolved") {
      throw new Error("expected a resolved Skill Mastery check");
    }
    expect(result.resolution.result.skill.check.request.modifiers).toEqual([
      { label: "Intelecto", value: 3 },
      { label: "Investigação", value: 4 },
      { label: "Outros", value: 1 },
      { label: "Esforço extra", value: 2 },
    ]);
    expect(result.resolution.result.skill.check.request.d20).toBe(10);
    expect(result.resolution.result.skill.check.total).toBe(20);
    expect(
      result.session.participants["hero-1"].extraEffort.pendingFatigue,
    ).toBe(1);
    expect(session).toEqual(before);
    expect(request).toEqual(beforeRequest);
  });

  it("rejects a participant mismatch before consuming effort", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortSkillMastery(session, {
        ...request,
        participantId: "hero-2",
      }),
    ).toThrow("extra-effort skill mastery participant must match actor");
    expect(session).toEqual(before);
  });

  it("rejects a repeated effort use without changing the session", () => {
    const first = executeExtraEffortSkillMastery(sessionWithHero(), request);
    const before = structuredClone(first.session);

    expect(() =>
      executeExtraEffortSkillMastery(first.session, request),
    ).toThrow("extra effort already used this turn");
    expect(first.session).toEqual(before);
  });

  it("does not expose session consumption when mastery validation fails", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortSkillMastery(session, {
        ...request,
        skill: { ...request.skill, masteredSkillIds: [] },
      }),
    ).toThrow("skill is not mastered: INVESTIGACAO");
    expect(session).toEqual(before);
  });

  it("returns automatic failure instead of routine success when Intellect is absent", () => {
    const session = sessionWithAbsentIntellectHero();
    const before = structuredClone(session);

    const result = executeExtraEffortSkillMastery(session, request);

    expect(result.resolution.kind).toBe("automatic-failure");
    if (result.resolution.kind === "automatic-failure") {
      expect(result.resolution.requiredAbilityId).toBe("INT");
    }
    expect(result.resolution).not.toHaveProperty("result.skill.check");
    expect(
      result.session.participants["hero-1"].extraEffort.pendingFatigue,
    ).toBe(1);
    expect(session).toEqual(before);
  });
});
