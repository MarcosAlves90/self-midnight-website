import { describe, expect, it, vi } from "vitest";

import { applySessionEvent, createSessionState } from "../../session-state";
import type { SessionState } from "../../session-state";
import { executeExtraEffortOpposedSkill } from "./execute-extra-effort-opposed-skill";
import type { ExtraEffortOpposedSkillRequest } from "./types";

const request: ExtraEffortOpposedSkillRequest = {
  extraEffort: {
    participantId: "hero-1",
    turnKey: "round-1:hero-1",
    checkKind: "pericia",
    mode: "circumstance",
  },
  participantId: "hero-1",
  side: "first",
  opposed: {
    first: {
      actorId: "hero-1",
      label: "Furtividade da heroína",
      skill: {
        id: "FURTIVIDADE",
        name: "Furtividade",
        attribute: "AGI",
        value: 4,
        others: 0,
      },
      attributes: [
        {
          id: "AGI",
          name: "Agilidade",
          abbreviation: "AGI",
          color: "amber",
          value: 3,
          type: "attribute",
        },
      ],
      modifiers: [{ label: "Escuridão", value: 1 }],
    },
    second: {
      actorId: "villain-1",
      label: "Percepção do vigia",
      skill: {
        id: "PERCEPCAO",
        name: "Percepção",
        attribute: "PRO",
        value: 2,
        others: 0,
      },
      attributes: [
        {
          id: "PRO",
          name: "Prontidão",
          abbreviation: "PRO",
          color: "indigo",
          value: 2,
          type: "attribute",
        },
      ],
      modifiers: [{ label: "Alerta", value: -1 }],
    },
  },
};

function sessionWithHero(): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "record-damage",
    participantId: "hero-1",
    amount: 1,
  }).state;
}

function sessionWithAbsentAgilityHero(): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero-1",
    kind: "character",
    absentAbilities: ["AGI"],
  }).state;
}

function sessionWithAbsentPerceptionVillain(): SessionState {
  const withHero = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero-1",
    kind: "character",
  }).state;

  return applySessionEvent(withHero, {
    type: "register-participant",
    participantId: "villain-1",
    kind: "character",
    absentAbilities: ["PRO"],
  }).state;
}

function sessionWithAbsentAgilityHeroAndPerceptionVillain(): SessionState {
  const withHero = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero-1",
    kind: "character",
    absentAbilities: ["AGI"],
  }).state;

  return applySessionEvent(withHero, {
    type: "register-participant",
    participantId: "villain-1",
    kind: "character",
    absentAbilities: ["PRO"],
  }).state;
}

describe("executeExtraEffortOpposedSkill", () => {
  it("adds the bonus only to the selected side", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);
    const beforeRequest = structuredClone(request);

    const result = executeExtraEffortOpposedSkill(
      session,
      request,
      vi.fn().mockReturnValueOnce(8).mockReturnValueOnce(10),
    );

    if (result.resolution.kind !== "resolved") {
      throw new Error("expected a resolved opposed skill check");
    }
    expect(result.resolution.result.first.check.request.modifiers).toEqual([
      { label: "Agilidade", value: 3 },
      { label: "Furtividade", value: 4 },
      { label: "Escuridão", value: 1 },
      { label: "Esforço extra", value: 2 },
    ]);
    expect(result.resolution.result.second.check.request.modifiers).toEqual([
      { label: "Prontidão", value: 2 },
      { label: "Percepção", value: 2 },
      { label: "Alerta", value: -1 },
    ]);
    expect(result.resolution.result.first.check.total).toBe(18);
    expect(result.resolution.result.second.check.total).toBe(13);
    expect(result.resolution.result.winner).toBe("first");
    expect(
      result.session.participants["hero-1"].extraEffort.pendingFatigue,
    ).toBe(1);
    expect(session).toEqual(before);
    expect(request).toEqual(beforeRequest);
  });

  it("rejects a participant mismatch before consuming effort or rolling", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);
    const roller = vi.fn(() => 10);

    expect(() =>
      executeExtraEffortOpposedSkill(
        session,
        { ...request, participantId: "villain-1" },
        roller,
      ),
    ).toThrow(
      "extra-effort opposed skill participant must match selected actor",
    );
    expect(roller).not.toHaveBeenCalled();
    expect(session).toEqual(before);
  });

  it("rejects a repeated effort use before rolling", () => {
    const first = executeExtraEffortOpposedSkill(
      sessionWithHero(),
      request,
      () => 10,
    );
    const roller = vi.fn(() => 20);
    const before = structuredClone(first.session);

    expect(() =>
      executeExtraEffortOpposedSkill(first.session, request, roller),
    ).toThrow("extra effort already used this turn");
    expect(roller).not.toHaveBeenCalled();
    expect(first.session).toEqual(before);
  });

  it("does not expose session consumption when the opposed roller fails", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortOpposedSkill(session, request, () => {
        throw new Error("roller failed");
      }),
    ).toThrow("roller failed");
    expect(session).toEqual(before);
  });

  it("lets the second side win without rolling when the selected first ability is absent", () => {
    const session = sessionWithAbsentAgilityHero();
    const before = structuredClone(session);
    const roller = vi.fn(() => 20);

    const result = executeExtraEffortOpposedSkill(session, request, roller);

    if (result.resolution.kind !== "automatic-failure") {
      throw new Error("expected an automatic opposed failure");
    }
    expect(result.resolution.winner).toBe("second");
    expect(roller).not.toHaveBeenCalled();
    expect(
      result.session.participants["hero-1"].extraEffort.pendingFatigue,
    ).toBe(1);
    expect(session).toEqual(before);
  });

  it("lets the selected first side win without rolling when the second ability is absent", () => {
    const session = sessionWithAbsentPerceptionVillain();
    const before = structuredClone(session);
    const roller = vi.fn(() => 20);

    const result = executeExtraEffortOpposedSkill(session, request, roller);

    if (result.resolution.kind !== "automatic-failure") {
      throw new Error("expected an automatic opposed failure");
    }
    expect(result.resolution.winner).toBe("first");
    expect(roller).not.toHaveBeenCalled();
    expect(
      result.session.participants["hero-1"].extraEffort.pendingFatigue,
    ).toBe(1);
    expect(session).toEqual(before);
  });

  it("does not invent a numeric winner when both opposed abilities are absent", () => {
    const session = sessionWithAbsentAgilityHeroAndPerceptionVillain();
    const before = structuredClone(session);
    const roller = vi.fn(() => 20);

    const result = executeExtraEffortOpposedSkill(session, request, roller);

    if (result.resolution.kind !== "automatic-failure") {
      throw new Error("expected an automatic opposed failure");
    }
    expect(result.resolution.winner).toBe("none");
    expect(roller).not.toHaveBeenCalled();
    expect(
      result.session.participants["hero-1"].extraEffort.pendingFatigue,
    ).toBe(1);
    expect(session).toEqual(before);
  });
});
