import { describe, expect, it, vi } from "vitest";

import { applySessionEvent, createSessionState } from "../../session-state";
import type { SessionState } from "../../session-state";
import { executeExtraEffortTeamwork } from "./execute-extra-effort-teamwork";
import type { ExtraEffortTeamworkRequest } from "./types";

const request: ExtraEffortTeamworkRequest = {
  extraEffort: {
    participantId: "hero-1",
    turnKey: "round-1:hero-1",
    checkKind: "pericia",
    mode: "circumstance",
  },
  participantId: "hero-1",
  participant: { role: "leader" },
  teamwork: {
    leader: {
      actorId: "hero-1",
      label: "Furtividade da heroína",
      skill: {
        id: "FURTIVIDADE",
        name: "Furtividade",
        attribute: "AGI",
        value: 4,
        others: 1,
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
    },
    helpers: [
      {
        actorId: "ally-1",
        label: "Investigação do aliado",
        skill: {
          id: "INVESTIGACAO",
          name: "Investigação",
          attribute: "INT",
          value: 2,
        },
        attributes: [
          {
            id: "INT",
            name: "Intelecto",
            abbreviation: "INT",
            color: "blue",
            value: 2,
            type: "attribute",
          },
        ],
      },
    ],
    target: { label: "CD da operação", value: 20, kind: "cd" },
  },
};

function sessionWithHero(): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "record-damage",
    participantId: "hero-1",
    amount: 1,
  }).state;
}

function sessionWithHeroAndAlly(): SessionState {
  const session = sessionWithHero();
  return applySessionEvent(session, {
    type: "record-damage",
    participantId: "ally-1",
    amount: 1,
  }).state;
}

function sessionWithAbsentAgilityLeader(): SessionState {
  const withLeader = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero-1",
    kind: "character",
    absentAbilities: ["AGI"],
  }).state;

  return applySessionEvent(withLeader, {
    type: "register-participant",
    participantId: "ally-1",
    kind: "character",
  }).state;
}

function sessionWithAbsentIntHelper(): SessionState {
  const withLeader = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero-1",
    kind: "character",
  }).state;

  return applySessionEvent(withLeader, {
    type: "register-participant",
    participantId: "ally-1",
    kind: "character",
    absentAbilities: ["INT"],
  }).state;
}

function sessionWithAbsentLeaderAndHelper(): SessionState {
  const withLeader = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero-1",
    kind: "character",
    absentAbilities: ["AGI"],
  }).state;

  return applySessionEvent(withLeader, {
    type: "register-participant",
    participantId: "ally-1",
    kind: "character",
    absentAbilities: ["INT"],
  }).state;
}

describe("executeExtraEffortTeamwork", () => {
  it("adds the bonus only to the selected leader", () => {
    const session = sessionWithHeroAndAlly();
    const before = structuredClone(session);
    const beforeRequest = structuredClone(request);

    const result = executeExtraEffortTeamwork(
      session,
      request,
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(10),
    );

    expect(result.resolution.kind).toBe("resolved");
    if (result.resolution.kind !== "resolved") return;

    expect(
      result.resolution.result.leader.check.request.modifiers,
    ).toContainEqual({
      label: "Esforço extra",
      value: 2,
    });
    expect(
      result.resolution.result.helpers[0].check.request.modifiers,
    ).not.toContainEqual({ label: "Esforço extra", value: 2 });
    expect(result.resolution.result.leader.check.total).toBe(20);
    expect(result.resolution.result.effectiveLeader.check.total).toBe(22);
    expect(
      result.session.participants["hero-1"].extraEffort.pendingFatigue,
    ).toBe(1);
    expect(session).toEqual(before);
    expect(request).toEqual(beforeRequest);
  });

  it("adds the bonus only to the selected helper", () => {
    const session = sessionWithHeroAndAlly();
    const helperRequest: ExtraEffortTeamworkRequest = {
      ...request,
      participantId: "ally-1",
      extraEffort: { ...request.extraEffort, participantId: "ally-1" },
      participant: { role: "helper", index: 0 },
    };

    const result = executeExtraEffortTeamwork(session, helperRequest, () => 10);

    expect(result.resolution.kind).toBe("resolved");
    if (result.resolution.kind !== "resolved") return;

    expect(
      result.resolution.result.leader.check.request.modifiers,
    ).not.toContainEqual({ label: "Esforço extra", value: 2 });
    expect(
      result.resolution.result.helpers[0].check.request.modifiers,
    ).toContainEqual({
      label: "Esforço extra",
      value: 2,
    });
    expect(result.resolution.result.totalHelperBonus).toBe(2);
  });

  it("composes the Teamwork advantage with a selected helper's extra effort", () => {
    const session = sessionWithHeroAndAlly();
    const helperRequest: ExtraEffortTeamworkRequest = {
      ...request,
      participantId: "ally-1",
      extraEffort: { ...request.extraEffort, participantId: "ally-1" },
      participant: { role: "helper", index: 0 },
      teamwork: {
        ...request.teamwork,
        helpers: [
          {
            ...request.teamwork.helpers[0],
            advantages: [
              {
                id: "adv-teamwork",
                advantageId: "trabalho_em_equipe",
                ranks: 1,
              },
            ],
          },
        ],
      },
    };

    const result = executeExtraEffortTeamwork(session, helperRequest, () => 10);

    expect(result.resolution.kind).toBe("resolved");
    if (result.resolution.kind !== "resolved") return;

    const modifiers =
      result.resolution.result.helpers[0].check.request.modifiers;
    expect(modifiers).toContainEqual({ label: "Esforço extra", value: 2 });
    expect(modifiers).toContainEqual({
      label: "Trabalho em equipe",
      value: 5,
    });
    expect(
      modifiers.filter(({ label }) => label === "Trabalho em equipe"),
    ).toHaveLength(1);
  });

  it("reports an absent leader without rolling and preserves effort cost", () => {
    const session = sessionWithAbsentAgilityLeader();
    const before = structuredClone(session);
    const roller = vi.fn(() => 20);

    const result = executeExtraEffortTeamwork(session, request, roller);

    expect(result.resolution.kind).toBe("automatic-failure");
    if (result.resolution.kind !== "automatic-failure") return;

    expect(result.resolution.failures).toEqual([
      expect.objectContaining({
        role: "leader",
        helperIndex: undefined,
        actorId: "hero-1",
        requiredAbilityId: "AGI",
        outcome: "failure",
      }),
    ]);
    expect(roller).not.toHaveBeenCalled();
    expect(
      result.session.participants["hero-1"].extraEffort.pendingFatigue,
    ).toBe(1);
    expect(session).toEqual(before);
  });

  it("reports an absent helper with its index without rolling", () => {
    const session = sessionWithAbsentIntHelper();
    const before = structuredClone(session);
    const roller = vi.fn(() => 20);

    const result = executeExtraEffortTeamwork(session, request, roller);

    expect(result.resolution.kind).toBe("automatic-failure");
    if (result.resolution.kind !== "automatic-failure") return;

    expect(result.resolution.failures).toEqual([
      expect.objectContaining({
        role: "helper",
        helperIndex: 0,
        actorId: "ally-1",
        requiredAbilityId: "INT",
        outcome: "failure",
      }),
    ]);
    expect(roller).not.toHaveBeenCalled();
    expect(
      result.session.participants["hero-1"].extraEffort.pendingFatigue,
    ).toBe(1);
    expect(session).toEqual(before);
  });

  it("reports all absent teamwork participants in stable order", () => {
    const session = sessionWithAbsentLeaderAndHelper();
    const roller = vi.fn(() => 20);

    const result = executeExtraEffortTeamwork(session, request, roller);

    expect(result.resolution.kind).toBe("automatic-failure");
    if (result.resolution.kind !== "automatic-failure") return;

    expect(
      result.resolution.failures.map(({ role, helperIndex }) => [
        role,
        helperIndex,
      ]),
    ).toEqual([
      ["leader", undefined],
      ["helper", 0],
    ]);
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects a participant mismatch before consuming effort or rolling", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);
    const roller = vi.fn(() => 10);

    expect(() =>
      executeExtraEffortTeamwork(
        session,
        { ...request, participantId: "ally-1" },
        roller,
      ),
    ).toThrow("extra-effort teamwork participant must match selected actor");
    expect(roller).not.toHaveBeenCalled();
    expect(session).toEqual(before);
  });

  it("rejects an invalid helper index before consuming effort", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortTeamwork(session, {
        ...request,
        participant: { role: "helper", index: 1 },
      }),
    ).toThrow("extra-effort teamwork helper index is invalid");
    expect(session).toEqual(before);
  });

  it("rejects a repeated effort use before rolling", () => {
    const first = executeExtraEffortTeamwork(
      sessionWithHero(),
      request,
      () => 10,
    );
    const roller = vi.fn(() => 20);
    const before = structuredClone(first.session);

    expect(() =>
      executeExtraEffortTeamwork(first.session, request, roller),
    ).toThrow("extra effort already used this turn");
    expect(roller).not.toHaveBeenCalled();
    expect(first.session).toEqual(before);
  });
});
