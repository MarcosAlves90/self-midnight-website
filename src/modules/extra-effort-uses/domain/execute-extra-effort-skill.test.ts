import { describe, expect, it, vi } from "vitest";

import { applySessionEvent, createSessionState } from "../../session-state";
import type { SessionState } from "../../session-state";
import { executeExtraEffortSkill } from "./execute-extra-effort-skill";
import type { ExtraEffortSkillRequest } from "./types";

const request: ExtraEffortSkillRequest = {
  extraEffort: {
    participantId: "hero-1",
    turnKey: "round-1:hero-1",
    checkKind: "pericia",
    mode: "circumstance",
  },
  participantId: "hero-1",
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
    target: { label: "CD", value: 18, kind: "cd" },
    modifiers: [{ label: "Cobertura", value: 2 }],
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

describe("executeExtraEffortSkill", () => {
  it("adds the extra-effort bonus to a character skill check", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    const result = executeExtraEffortSkill(session, request, () => 7);

    if (result.resolution.kind !== "resolved") {
      throw new Error("expected a resolved Skill check");
    }
    expect(result.resolution.result.skill.check.request.modifiers).toEqual([
      { label: "Intelecto", value: 3 },
      { label: "Investigação", value: 4 },
      { label: "Outros", value: 1 },
      { label: "Cobertura", value: 2 },
      { label: "Esforço extra", value: 2 },
    ]);
    expect(result.resolution.result.skill.check.total).toBe(19);
    expect(result.session.participants["hero-1"].extraEffort.pendingFatigue).toBe(
      1,
    );
    expect(session).toEqual(before);
    expect(request.skill.modifiers).toEqual([
      { label: "Cobertura", value: 2 },
    ]);
  });

  it("rejects a participant mismatch before consuming effort", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);
    const roller = vi.fn(() => 7);

    expect(() =>
      executeExtraEffortSkill(
        session,
        { ...request, participantId: "hero-2" },
        roller,
      ),
    ).toThrow("extra-effort skill participant must match actor");
    expect(roller).not.toHaveBeenCalled();
    expect(session).toEqual(before);
  });

  it("rejects a repeated effort use before rolling", () => {
    const first = executeExtraEffortSkill(sessionWithHero(), request, () => 7);
    const roller = vi.fn(() => 20);
    const before = structuredClone(first.session);

    expect(() =>
      executeExtraEffortSkill(first.session, request, roller),
    ).toThrow("extra effort already used this turn");
    expect(roller).not.toHaveBeenCalled();
    expect(first.session).toEqual(before);
  });

  it("does not expose session consumption when the skill roller fails", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortSkill(session, request, () => {
        throw new Error("roller failed");
      }),
    ).toThrow("roller failed");
    expect(session).toEqual(before);
  });

  it("returns automatic failure without rolling when Intellect is absent", () => {
    const session = sessionWithAbsentIntellectHero();
    const before = structuredClone(session);
    const roller = vi.fn(() => 20);

    const result = executeExtraEffortSkill(session, request, roller);

    expect(result.resolution.kind).toBe("automatic-failure");
    if (result.resolution.kind === "automatic-failure") {
      expect(result.resolution.requiredAbilityId).toBe("INT");
    }
    expect(roller).not.toHaveBeenCalled();
    expect(result.session.participants["hero-1"].extraEffort.pendingFatigue).toBe(
      1,
    );
    expect(session).toEqual(before);
  });
});
