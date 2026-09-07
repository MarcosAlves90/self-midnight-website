import { describe, expect, it, vi } from "vitest";

import {
  resolveCharacterTeamworkCheck,
  resolveCharacterTeamworkCheckOutcome,
} from "./resolve-character-teamwork";
import type { CharacterTeamworkCheckRequest } from "./types";
import { applySessionEvent, createSessionState } from "../../session-state";

const request: CharacterTeamworkCheckRequest = {
  leader: {
    actorId: "hero-1",
    label: "Furtividade",
    skill: {
      id: "FURTIVIDADE",
      name: "Furtividade",
      attribute: "AGI",
      value: 4,
      others: 1,
      onlyTrained: true,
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
    modifiers: [{ label: "Escuridão", value: 2 }],
  },
  helpers: [
    {
      actorId: "ally-1",
      label: "Investigação",
      skill: {
        id: "INVESTIGACAO",
        name: "Investigação",
        attribute: "INT",
        value: 2,
        onlyTrained: true,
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
    {
      actorId: "ally-2",
      label: "Tecnologia",
      skill: {
        id: "TECNOLOGIA",
        name: "Tecnologia",
        attribute: "INT",
        value: 5,
        onlyTrained: true,
      },
      attributes: [
        {
          id: "INT",
          name: "Intelecto",
          abbreviation: "INT",
          color: "blue",
          value: 4,
          type: "attribute",
        },
      ],
      modifiers: [{ label: "Ferramentas", value: 10 }],
    },
  ],
  target: { label: "CD da operação", value: 20, kind: "cd" },
};

describe("resolveCharacterTeamworkCheck", () => {
  it("projects every character and preserves participant identity", () => {
    const roller = vi.fn(() => 10);
    const result = resolveCharacterTeamworkCheck(request, roller);

    expect(roller).toHaveBeenCalledTimes(3);
    expect(result.request).toBe(request);
    expect(result.leader).toMatchObject({
      actorId: "hero-1",
      skillId: "FURTIVIDADE",
      check: {
        total: 20,
        request: {
          target: request.target,
          modifiers: [
            { label: "Agilidade", value: 3 },
            { label: "Furtividade", value: 4 },
            { label: "Outros", value: 1 },
            { label: "Escuridão", value: 2 },
          ],
        },
      },
    });
    expect(result.effectiveLeader).toMatchObject({
      actorId: "hero-1",
      skillId: "FURTIVIDADE",
      check: {
        total: 25,
        margin: 5,
        request: {
          d20: 10,
          modifiers: [
            { label: "Agilidade", value: 3 },
            { label: "Furtividade", value: 4 },
            { label: "Outros", value: 1 },
            { label: "Escuridão", value: 2 },
            { label: "Auxílio de equipe", value: 5 },
          ],
        },
      },
    });
    expect(
      result.helpers.map(({ actorId, skillId, check, bonus }) => ({
        actorId,
        skillId,
        total: check.total,
        bonus,
      })),
    ).toEqual([
      { actorId: "ally-1", skillId: "INVESTIGACAO", total: 14, bonus: 2 },
      { actorId: "ally-2", skillId: "TECNOLOGIA", total: 29, bonus: 5 },
    ]);
    expect(result.totalHelperBonus).toBe(5);
  });

  it("adds the Teamwork advantage bonus to a supporting helper check", () => {
    const result = resolveCharacterTeamworkCheck(
      {
        ...request,
        helpers: [
          {
            ...request.helpers[0],
            advantages: [
              {
                id: "adv-teamwork",
                advantageId: "trabalho_em_equipe",
                ranks: 1,
              },
            ],
          },
          request.helpers[1],
        ],
      },
      () => 10,
    );

    expect(result.helpers[0].check.request.modifiers).toContainEqual({
      label: "Trabalho em equipe",
      value: 5,
    });
    expect(result.helpers[0].check.total).toBe(19);
  });

  it("does not apply the Teamwork advantage to the leader check", () => {
    const result = resolveCharacterTeamworkCheck(
      {
        ...request,
        leader: {
          ...request.leader,
          advantages: [
            {
              id: "adv-teamwork",
              advantageId: "trabalho_em_equipe",
              ranks: 1,
            },
          ],
        },
        helpers: [],
      },
      () => 10,
    );

    expect(result.leader.check.request.modifiers).not.toContainEqual({
      label: "Trabalho em equipe",
      value: 5,
    });
    expect(result.leader.check.total).toBe(20);
  });

  it("ignores unknown and zero-rank advantages for helper support", () => {
    const result = resolveCharacterTeamworkCheck(
      {
        ...request,
        helpers: [
          {
            ...request.helpers[0],
            advantages: [
              {
                id: "adv-unknown",
                advantageId: "vantagem_desconhecida",
                ranks: 1,
              },
              {
                id: "adv-zero",
                advantageId: "trabalho_em_equipe",
                ranks: 0,
              },
            ],
          },
        ],
      },
      () => 10,
    );

    expect(result.helpers[0].check.request.modifiers).not.toContainEqual({
      label: "Trabalho em equipe",
      value: 5,
    });
    expect(result.helpers[0].check.total).toBe(14);
  });

  it("rejects an untrained participant before rolling", () => {
    const roller = vi.fn(() => 10);

    expect(() =>
      resolveCharacterTeamworkCheck(
        {
          ...request,
          helpers: [
            {
              ...request.helpers[0],
              skill: { ...request.helpers[0].skill, value: 0 },
            },
          ],
        },
        roller,
      ),
    ).toThrow("skill requires training");
    expect(roller).not.toHaveBeenCalled();
  });

  it("projects a scoped condition through the teamwork leader adapter", () => {
    let session = createSessionState();
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "perception-impaired-1",
        participantId: "hero-1",
        conditionId: "perception-impaired",
        label: "Perception Impaired",
        components: ["check"],
      },
    }).state;

    const result = resolveCharacterTeamworkCheck(
      {
        ...request,
        leader: { ...request.leader, session, checkTrait: "perception" },
      },
      () => 10,
    );

    expect(result.leader.check.request.checkTrait).toBe("perception");
    expect(result.leader.check.request.modifiers).toContainEqual({
      label: "Perception Impaired",
      value: -2,
    });
  });

  it("preserves the helper check trait in the core teamwork resolution", () => {
    const result = resolveCharacterTeamworkCheck(
      {
        ...request,
        helpers: [
          { ...request.helpers[0], checkTrait: "perception" },
          ...request.helpers.slice(1),
        ],
      },
      () => 10,
    );

    expect(result.helpers[0].check.request.checkTrait).toBe("perception");
  });

  it("rejects missing attributes before rolling", () => {
    const roller = vi.fn(() => 10);

    expect(() =>
      resolveCharacterTeamworkCheck(
        { ...request, leader: { ...request.leader, attributes: [] } },
        roller,
      ),
    ).toThrow("attribute not found: AGI");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects malformed circumstances before rolling", () => {
    const roller = vi.fn(() => 10);

    expect(() =>
      resolveCharacterTeamworkCheck(
        {
          ...request,
          leader: { ...request.leader, modifiers: [{ label: "", value: 1 }] },
        },
        roller,
      ),
    ).toThrow("opposed check modifier label must not be empty");
    expect(roller).not.toHaveBeenCalled();
  });

  it("does not mutate characters or the target", () => {
    const before = structuredClone(request);

    resolveCharacterTeamworkCheck(request, () => 10);

    expect(request).toEqual(before);
  });
});

function sessionWithAbsentAbility(
  participantId: string,
  abilityId: "AGI" | "INT",
) {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId,
    kind: "character",
    absentAbilities: [abilityId],
  }).state;
}

describe("resolveCharacterTeamworkCheckOutcome", () => {
  it("reports an absent leader without rolling any participant", () => {
    const roller = vi.fn(() => 10);
    const result = resolveCharacterTeamworkCheckOutcome(
      {
        ...request,
        leader: {
          ...request.leader,
          session: sessionWithAbsentAbility("hero-1", "AGI"),
        },
      },
      roller,
    );

    expect(result.kind).toBe("automatic-failure");
    if (result.kind !== "automatic-failure") return;

    expect(result.failures).toEqual([
      expect.objectContaining({
        role: "leader",
        helperIndex: undefined,
        actorId: "hero-1",
        skillId: "FURTIVIDADE",
        requiredAbilityId: "AGI",
        outcome: "failure",
      }),
    ]);
    expect(result).not.toHaveProperty("result");
    expect(result.explanation).toContain("grau");
    expect(roller).not.toHaveBeenCalled();
  });

  it("reports an absent helper with its stable index", () => {
    const roller = vi.fn(() => 10);
    const result = resolveCharacterTeamworkCheckOutcome(
      {
        ...request,
        helpers: [
          {
            ...request.helpers[0],
            session: sessionWithAbsentAbility("ally-1", "INT"),
          },
          request.helpers[1],
        ],
      },
      roller,
    );

    expect(result.kind).toBe("automatic-failure");
    if (result.kind !== "automatic-failure") return;

    expect(result.failures).toEqual([
      expect.objectContaining({
        role: "helper",
        helperIndex: 0,
        actorId: "ally-1",
        skillId: "INVESTIGACAO",
        requiredAbilityId: "INT",
        outcome: "failure",
      }),
    ]);
    expect(roller).not.toHaveBeenCalled();
  });

  it("preserves leader-then-helper order for multiple automatic failures", () => {
    const result = resolveCharacterTeamworkCheckOutcome(
      {
        ...request,
        leader: {
          ...request.leader,
          session: sessionWithAbsentAbility("hero-1", "AGI"),
        },
        helpers: [
          {
            ...request.helpers[0],
            session: sessionWithAbsentAbility("ally-1", "INT"),
          },
        ],
      },
      () => 10,
    );

    expect(result.kind).toBe("automatic-failure");
    if (result.kind !== "automatic-failure") return;

    expect(
      result.failures.map(({ role, helperIndex }) => [role, helperIndex]),
    ).toEqual([
      ["leader", undefined],
      ["helper", 0],
    ]);
  });

  it("delegates to the legacy teamwork resolver when all participants are eligible", () => {
    const roller = vi.fn(() => 10);
    const result = resolveCharacterTeamworkCheckOutcome(request, roller);

    expect(result.kind).toBe("resolved");
    if (result.kind !== "resolved") return;

    expect(result.result.effectiveLeader.check.total).toBe(25);
    expect(roller).toHaveBeenCalledTimes(3);
  });

  it("does not mutate the teamwork request or session while preflighting", () => {
    const input = {
      ...request,
      leader: {
        ...request.leader,
        session: sessionWithAbsentAbility("hero-1", "AGI"),
      },
    };
    const before = structuredClone(input);

    resolveCharacterTeamworkCheckOutcome(input, () => 10);

    expect(input).toEqual(before);
  });
});
