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
  executeTeamAttackWithAffliction,
  type TeamAttackAfflictionExecutionRequest,
} from "./execute-team-attack-affliction";

const defense = { label: "Aparar", value: 15, kind: "defesa" } as const;

function afflictionPower(overrides: Partial<Power> = {}): Power {
  return {
    id: "stun",
    name: "Pulso neural",
    rank: 3,
    descriptors: ["mental"],
    modifiers: [],
    effects: [
      {
        id: "aflicao",
        name: "Aflição",
        baseCost: 1,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "perto",
        duration: "instantaneo",
      },
    ],
    effectOptions: {
      aflicao: {
        aflicaoResistencia: "vontade",
        aflicaoGrau1: "tonto",
        aflicaoGrau2: "atordoado",
        aflicaoGrau3: "incapacitado",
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
    powers: [afflictionPower()],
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
  overrides: Partial<TeamAttackAfflictionExecutionRequest> = {},
): TeamAttackAfflictionExecutionRequest {
  const power = afflictionPower();
  return {
    teamAttack: {
      targetId: "villain-1",
      members: [
        {
          power,
          attack: {
            attackerId: "hero-1",
            targetId: "villain-1",
            effectId: "aflicao",
            modifiers: [{ label: "Luta", value: 5 }],
            targetDefense: defense,
            checkTrait: "fighting",
          },
          effectRank: 3,
          resistanceId: "vontade",
          role: "main",
        },
        {
          power,
          attack: {
            attackerId: "hero-2",
            targetId: "villain-1",
            effectId: "aflicao",
            modifiers: [{ label: "Luta", value: 5 }],
            targetDefense: defense,
            checkTrait: "fighting",
          },
          effectRank: 3,
          resistanceId: "vontade",
          role: "support",
          advantages: [
            { id: "teamwork", advantageId: "trabalho_em_equipe", ranks: 1 },
          ],
        },
      ],
    },
    actionType: "standard",
    conditionInstanceIdPrefix: "encounter:team-affliction",
    targetCharacter: character("villain-1"),
    ...overrides,
  };
}

describe("executeTeamAttackWithAffliction", () => {
  it("resolves one shared Affliction resistance with the Team Attack bonus", () => {
    const rollD20 = vi
      .fn()
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(8);

    const result = executeTeamAttackWithAffliction(
      startedEncounter(),
      session(),
      request(),
      rollD20,
    );
    const resolved =
      result.affliction?.kind === "resolved"
        ? result.affliction.resolution
        : null;

    expect(result.resolution.outcome).toBe("hit");
    expect(result.resolution.bonus).toBe(5);
    expect(resolved?.resistance).toMatchObject({
      outcome: "failed",
      request: { difficulty: { value: 18 } },
    });
    expect(resolved?.application.stage?.failureDegree).toBe(2);
    expect(result.session.participants["villain-1"]?.conditions).toEqual(
      expect.arrayContaining([expect.objectContaining({ label: "Atordoado" })]),
    );
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
    expect(result.encounter.actionsByParticipant["hero-2"].standard).toBe(0);
    expect(rollD20).toHaveBeenCalledTimes(3);
  });

  it("consumes coordinated actions but skips resistance on a team miss", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1);
    const result = executeTeamAttackWithAffliction(
      startedEncounter(),
      session(),
      request(),
      rollD20,
    );

    expect(result.resolution.outcome).toBe("miss");
    expect(result.affliction).toBeNull();
    expect(result.session.participants["villain-1"]?.conditions ?? []).toEqual(
      [],
    );
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
    expect(result.encounter.actionsByParticipant["hero-2"].standard).toBe(0);
    expect(rollD20).toHaveBeenCalledTimes(2);
  });

  it("rejects different per-degree conditions before consuming actions", () => {
    const valid = request();
    const mismatchedPower = afflictionPower({
      effectOptions: {
        aflicao: {
          aflicaoResistencia: "vontade",
          aflicaoGrau1: "tonto",
          aflicaoGrau2: "indefeso",
          aflicaoGrau3: "incapacitado",
        },
      },
    });
    const invalid: TeamAttackAfflictionExecutionRequest = {
      ...valid,
      teamAttack: {
        ...valid.teamAttack,
        members: valid.teamAttack.members.map((member, index) =>
          index === 1 ? { ...member, power: mismatchedPower } : member,
        ),
      },
    };
    const encounter = startedEncounter();
    const before = structuredClone(encounter);
    const rollD20 = vi.fn().mockReturnValue(15);

    expect(() =>
      executeTeamAttackWithAffliction(encounter, session(), invalid, rollD20),
    ).toThrow("conditions");
    expect(encounter).toEqual(before);
    expect(rollD20).not.toHaveBeenCalled();
  });
});
