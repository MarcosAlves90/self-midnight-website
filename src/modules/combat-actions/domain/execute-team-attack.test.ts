import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { EncounterState } from "../../encounter-state";
import type { TeamAttackRequest } from "../../combat-resolution";
import {
  executeTeamAttack,
  isTeamAttackCritical,
  type TeamAttackExecutionRequest,
} from "./execute-team-attack";

const defense = { label: "Esquiva", value: 15, kind: "defesa" } as const;

function startedEncounter(): EncounterState {
  let state = createEncounterState("encounter-1");
  for (const participant of [
    { id: "hero-1", label: "Herói 1", initiative: 10 },
    { id: "hero-2", label: "Herói 2", initiative: 5 },
    { id: "villain-1", label: "Vilão", initiative: 1 },
  ]) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant,
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function coordinatedEncounter(): EncounterState {
  return applyEncounterEvent(startedEncounter(), {
    type: "delay-turn",
    participantId: "hero-1",
  }).state;
}

function teamAttack(): TeamAttackRequest {
  return {
    targetId: "villain-1",
    members: [
      {
        attack: {
          attackerId: "hero-1",
          targetId: "villain-1",
          effectId: "damage",
          modifiers: [],
          targetDefense: defense,
        },
        effectRank: 5,
        resistanceId: "toughness",
        role: "main",
      },
      {
        attack: {
          attackerId: "hero-2",
          targetId: "villain-1",
          effectId: "damage",
          modifiers: [],
          targetDefense: defense,
        },
        effectRank: 4,
        resistanceId: "toughness",
        role: "support",
      },
    ],
  };
}

function request(
  overrides: Partial<TeamAttackExecutionRequest> = {},
): TeamAttackExecutionRequest {
  return {
    teamAttack: teamAttack(),
    actionType: "standard",
    ...overrides,
  };
}

describe("executeTeamAttack", () => {
  it.each([
    { minions: ["hero-1"], defenseValue: 15, critical: false },
    { minions: ["hero-1", "villain-1"], defenseValue: 15, critical: true },
    { minions: [], defenseValue: 25, critical: false },
  ])("checks the effective lead's critical without taking away a natural-20 hit: $minions vs $defenseValue",
    ({ minions, defenseValue, critical }) => {
      const encounter = { ...coordinatedEncounter(), minionParticipantIds: minions };
      const base = teamAttack();
      const result = executeTeamAttack(encounter, request({
        teamAttack: { ...base, members: base.members.map((m) => ({
          ...m, attack: { ...m.attack, targetDefense: { ...defense, value: defenseValue } },
        })) },
      }), vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(1));
      expect(result.resolution.mainMemberId).toBe("hero-1");
      expect(result.resolution.outcome).toBe("hit");
      expect(isTeamAttackCritical(encounter, result.resolution)).toBe(critical);
    });

  it("resolves the coordinated attacks and consumes one standard action from every member", () => {
    const rollD20 = vi.fn().mockReturnValue(15);

    const result = executeTeamAttack(
      coordinatedEncounter(),
      request(),
      rollD20,
    );

    expect(rollD20).toHaveBeenCalledTimes(2);
    expect(result.resolution.outcome).toBe("hit");
    expect(result.resolution.bonus).toBe(2);
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
    expect(result.encounter.actionsByParticipant["hero-2"].standard).toBe(0);
    expect(result.action).toEqual({
      type: "spend-team-attack",
      participantIds: ["hero-1", "hero-2"],
      actionType: "standard",
    });
  });

  it("rejects a Team Attack before rolling when a member did not Delay", () => {
    const rollD20 = vi.fn().mockReturnValue(15);
    const encounter = coordinatedEncounter();
    const withoutDelay = {
      ...encounter,
      delayedTurnsByParticipant: undefined,
    };

    expect(() => executeTeamAttack(withoutDelay, request(), rollD20)).toThrow(
      "team attack participant must have delayed",
    );
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects an action type other than standard without mutating the encounter", () => {
    const encounter = coordinatedEncounter();
    const before = structuredClone(encounter);

    expect(() =>
      executeTeamAttack(
        encounter,
        request({ actionType: "full" as "standard" }),
        () => 15,
      ),
    ).toThrow("team attack action type must be standard");
    expect(encounter).toEqual(before);
  });

  it("does not consume actions when the Team Attack request is structurally invalid", () => {
    const encounter = coordinatedEncounter();
    const before = structuredClone(encounter);
    const valid = teamAttack();
    const invalid: TeamAttackRequest = {
      ...valid,
      members: [
        valid.members[0],
        {
          ...valid.members[1],
          attack: { ...valid.members[1].attack, targetId: "other-target" },
        },
      ],
    };

    expect(() =>
      executeTeamAttack(encounter, request({ teamAttack: invalid }), () => 15),
    ).toThrow("team attack members must share the target");
    expect(encounter).toEqual(before);
  });
});
