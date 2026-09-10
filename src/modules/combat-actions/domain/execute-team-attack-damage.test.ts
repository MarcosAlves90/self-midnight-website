import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import type { Power } from "@/modules/powers";
import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import { applySessionEvent, createSessionState } from "../../session-state";
import type { EncounterState } from "../../encounter-state";
import type { SessionState } from "../../session-state";
import {
  executeTeamAttackWithDamage,
  type TeamAttackDamageExecutionRequest,
} from "./execute-team-attack-damage";

const defense = { label: "Esquiva", value: 15, kind: "defesa" } as const;

function damagePower(): Power {
  return {
    id: "blast",
    name: "Rajada",
    rank: 5,
    descriptors: [],
    modifiers: [],
    effects: [
      {
        id: "dano",
        name: "Dano",
        baseCost: 1,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "distancia",
        duration: "instantaneo",
      },
    ],
  };
}

function targetCharacter(): CharacterDocument {
  return {
    id: "char-villain-1",
    userId: "villain-1",
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: {
      name: "Vilão",
      heroName: "Vilão",
    } as CharacterDocument["identity"],
    attributes: [],
    skills: [],
    powers: [],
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
  let state = createEncounterState("encounter-1");
  for (const participant of [
    { id: "hero-1", label: "Herói 1", initiative: 10 },
    { id: "hero-2", label: "Herói 2", initiative: 5 },
    {
      id: "villain-1",
      label: "Vilão",
      initiative: 1,
      characterId: "char-villain-1",
    },
  ]) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        ...participant,
        ...(participant.id !== "villain-1"
          ? { characterId: `char-${participant.id}` }
          : {}),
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
  overrides: Partial<TeamAttackDamageExecutionRequest> = {},
): TeamAttackDamageExecutionRequest {
  const power = damagePower();
  return {
    teamAttack: {
      targetId: "villain-1",
      members: [
        {
          power,
          attack: {
            attackerId: "hero-1",
            targetId: "villain-1",
            effectId: "dano",
            modifiers: [],
            targetDefense: defense,
          },
          effectRank: 5,
          resistanceId: "resistencia",
          role: "main",
        },
        {
          power,
          attack: {
            attackerId: "hero-2",
            targetId: "villain-1",
            effectId: "dano",
            modifiers: [],
            targetDefense: defense,
          },
          effectRank: 5,
          resistanceId: "resistencia",
          role: "support",
        },
      ],
    },
    actionType: "standard",
    targetCharacter: targetCharacter(),
    ...overrides,
  };
}

describe("executeTeamAttackWithDamage", () => {
  it("resolves one shared Damage resistance with the Team Attack bonus", () => {
    const rollD20 = vi
      .fn()
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(1);

    const result = executeTeamAttackWithDamage(
      startedEncounter(),
      session(),
      request(),
      rollD20,
    );

    expect(result.resolution.outcome).toBe("hit");
    expect(result.resolution.bonus).toBe(2);
    expect(result.damage?.resistance).toMatchObject({
      outcome: "failed",
      request: { difficulty: { value: 22 } },
    });
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
    expect(result.encounter.actionsByParticipant["hero-2"].standard).toBe(0);
    expect(rollD20).toHaveBeenCalledTimes(3);
  });

  it("rejects a forged effect rank before consuming actions or rolling", () => {
    const encounter = startedEncounter();
    const before = structuredClone(encounter);
    const rollD20 = vi.fn().mockReturnValue(15);
    const valid = request();
    const invalid: TeamAttackDamageExecutionRequest = {
      ...valid,
      teamAttack: {
        ...valid.teamAttack,
        members: valid.teamAttack.members.map((member, index) =>
          index === 0 ? { ...member, effectRank: 99 } : member,
        ),
      },
    };

    expect(() =>
      executeTeamAttackWithDamage(encounter, session(), invalid, rollD20),
    ).toThrow("effect rank must match the selected power");
    expect(encounter).toEqual(before);
    expect(rollD20).not.toHaveBeenCalled();
  });
});
