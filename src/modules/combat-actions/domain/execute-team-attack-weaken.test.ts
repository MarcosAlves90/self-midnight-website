import { setEncounterSecondChanceApproval } from "@/modules/encounter-state/domain/second-chance-approvals";
import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import type { Power } from "../../powers";
import {
  applyEncounterEvent,
  createEncounterState,
  type EncounterState,
} from "../../encounter-state";
import { applySessionEvent, createSessionState } from "../../session-state";
import type { SessionState } from "../../session-state";
import {
  executeTeamAttackWithWeaken,
  type TeamAttackWeakenExecutionRequest,
} from "./execute-team-attack-weaken";

const defense = { label: "Aparar", value: 15, kind: "defesa" } as const;

function weakenPower(overrides: Partial<Power> = {}): Power {
  return {
    id: "drain",
    name: "Dreno de força",
    rank: 5,
    descriptors: [],
    modifiers: [],
    effects: [
      {
        id: "enfraquecer",
        name: "Enfraquecer",
        baseCost: 1,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "perto",
        duration: "instantaneo",
      },
    ],
    effectOptions: {
      enfraquecer: {
        enfraquecerResistencia: "fortitude",
        enfraquecerAlvo: "forca",
      },
    },
    ...overrides,
  };
}

function character(id: string): CharacterDocument {
  return {
    id: `char-${id}`,
    userId: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes: [
      ["FOR", 1],
      ["VIG", 2],
      ["AGI", 3],
      ["DES", 4],
      ["LUT", 5],
      ["INT", 0],
      ["PRO", 1],
      ["PRE", 0],
    ].map(([attributeId, value]) => ({
      id: String(attributeId),
      name: String(attributeId),
      abbreviation: String(attributeId),
      color: "",
      value: Number(value),
      type: "attribute" as const,
    })),
    skills: [],
    powers: [weakenPower()],
    advantages: [],
    status: { powerLevel: 10, extraPoints: 0 },
    defenses: {
      aparar: 0,
      esquiva: 0,
      fortitude: 0,
      resistencia: 0,
      vontade: 0,
    },
    customDescriptors: [],
  };
}

function startedEncounter(): EncounterState {
  let state = createEncounterState("encounter");
  for (const [id, initiative] of [
    ["hero-1", 20],
    ["hero-2", 10],
    ["villain-1", 1],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id,
        label: id,
        initiative,
        characterId: `char-${id}`,
      },
    }).state;
  }
  state = applyEncounterEvent(state, { type: "start-encounter" }).state;
  return applyEncounterEvent(state, {
    type: "delay-turn",
    participantId: "hero-1",
  }).state;
}

function session(): SessionState {
  let state = createSessionState();
  for (const id of ["hero-1", "hero-2", "villain-1"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return state;
}

function request(
  overrides: Partial<TeamAttackWeakenExecutionRequest> = {},
): TeamAttackWeakenExecutionRequest {
  const power = weakenPower();
  return {
    teamAttack: {
      targetId: "villain-1",
      members: [
        {
          power,
          traitId: "forca",
          attack: {
            attackerId: "hero-1",
            targetId: "villain-1",
            effectId: "enfraquecer",
            modifiers: [],
            targetDefense: defense,
            checkTrait: "fighting",
          },
          effectRank: 5,
          resistanceId: "fortitude",
          role: "main",
        },
        {
          power,
          traitId: "forca",
          attack: {
            attackerId: "hero-2",
            targetId: "villain-1",
            effectId: "enfraquecer",
            modifiers: [],
            targetDefense: defense,
            checkTrait: "fighting",
          },
          effectRank: 5,
          resistanceId: "fortitude",
          role: "support",
        },
      ],
    },
    actionType: "standard",
    targetCharacter: character("villain-1"),
    ...overrides,
  };
}

describe("executeTeamAttackWithWeaken", () => {
  it("resolves one shared Weaken resistance with the Team Attack bonus", () => {
    const rollD20 = vi
      .fn()
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(1);

    const result = executeTeamAttackWithWeaken(
      startedEncounter(),
      session(),
      request(),
      rollD20,
    );
    const resolved =
      result.weaken?.kind === "resolved" ? result.weaken.resolution : null;

    expect(result.resolution.outcome).toBe("hit");
    expect(result.resolution.bonus).toBe(2);
    expect(resolved?.resistance).toMatchObject({
      outcome: "failed",
      request: { difficulty: { value: 17 } },
    });
    expect(resolved?.lostPoints).toBe(5);
    expect(result.session.participants["villain-1"]?.weakenedTraits).toEqual([
      expect.objectContaining({ traitId: "forca", points: 5 }),
    ]);
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
    expect(result.encounter.actionsByParticipant["hero-2"].standard).toBe(0);
    expect(rollD20).toHaveBeenCalledTimes(3);
  });

  it("consumes coordinated actions but skips resistance on a team miss", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1);
    const result = executeTeamAttackWithWeaken(
      startedEncounter(),
      session(),
      request(),
      rollD20,
    );

    expect(result.resolution.outcome).toBe("miss");
    expect(result.weaken).toBeNull();
    expect(
      result.session.participants["villain-1"]?.weakenedTraits ?? [],
    ).toEqual([]);
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
    expect(result.encounter.actionsByParticipant["hero-2"].standard).toBe(0);
    expect(rollD20).toHaveBeenCalledTimes(2);
  });

  it("rejects different target traits before consuming actions", () => {
    const valid = request();
    const invalid: TeamAttackWeakenExecutionRequest = {
      ...valid,
      teamAttack: {
        ...valid.teamAttack,
        members: valid.teamAttack.members.map((member, index) =>
          index === 1 ? { ...member, traitId: "destreza" } : member,
        ),
      },
    };
    const encounter = startedEncounter();
    const before = structuredClone(encounter);
    const rollD20 = vi.fn().mockReturnValue(15);

    expect(() =>
      executeTeamAttackWithWeaken(encounter, session(), invalid, rollD20),
    ).toThrow("target trait");
    expect(encounter).toEqual(before);
    expect(rollD20).not.toHaveBeenCalled();
  });
});

it.each([true, false])("retries the actual combined Weaken save only for an approved match: %s", (matches) => {
  const focus = { kind: "effect", effectId: "enfraquecer", descriptor: "shadow" } as const;
  const target = { ...character("villain-1"), advantages: [{
    id: "sc", advantageId: "segunda_chance", ranks: 1, secondChanceFocuses: [focus],
  }] };
  const approved = setEncounterSecondChanceApproval(startedEncounter(), "villain-1", target, focus, true);
  const base = request();
  const roll = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(15)
    .mockReturnValueOnce(1).mockReturnValueOnce(20);
  const result = executeTeamAttackWithWeaken(approved, session(), {
    ...base, targetCharacter: target, teamAttack: { ...base.teamAttack, members: base.teamAttack.members.map((member) => ({
      ...member, power: { ...member.power, descriptors: [matches ? "shadow" : "wind"] },
    })) },
  }, roll);
  expect(result.weaken?.kind === "resolved" && result.weaken.resolution.resistance.outcome)
    .toBe(matches ? "resisted" : "failed");
  expect(roll).toHaveBeenCalledTimes(matches ? 4 : 3);
});
