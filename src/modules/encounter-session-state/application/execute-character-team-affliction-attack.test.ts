import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import {
  applySessionEvent,
  createSessionState,
  type AbilityId,
} from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import {
  executeCharacterTeamAfflictionAttack,
  listCharacterTeamAfflictionAttackOptions,
  type ExecuteCharacterTeamAfflictionAttackRequest,
} from "./execute-character-team-affliction-attack";

const attributes = [
  ["FOR", 1],
  ["VIG", 2],
  ["AGI", 3],
  ["DES", 4],
  ["LUT", 5],
  ["INT", 0],
  ["PRO", 1],
  ["PRE", 0],
].map(([id, value]) => ({
  id: String(id),
  name: String(id),
  abbreviation: String(id),
  color: "",
  value: Number(value),
  type: "attribute" as const,
}));

function afflictionPower(overrides: Partial<Power> = {}): Power {
  return {
    id: "power-affliction-1",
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

function character(
  id: string,
  powers: Power[] = [afflictionPower()],
): CharacterDocument {
  return {
    id: `char-${id}`,
    userId: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes: structuredClone(attributes),
    skills: [],
    powers,
    advantages:
      id === "support-1"
        ? [{ id: "teamwork", advantageId: "trabalho_em_equipe", ranks: 1 }]
        : [],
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

function coordinatedEncounter() {
  let state = createEncounterState("encounter");
  for (const [id, initiative] of [
    ["actor-1", 20],
    ["support-1", 10],
    ["target-1", 1],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id, label: id, initiative, characterId: `char-${id}` },
    }).state;
  }
  state = applyEncounterEvent(state, { type: "start-encounter" }).state;
  return applyEncounterEvent(state, {
    type: "delay-turn",
    participantId: "actor-1",
  }).state;
}

function session(targetAbsentAbilities: readonly AbilityId[] = []) {
  let state = createSessionState();
  for (const id of ["actor-1", "support-1", "target-1"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
      ...(id === "target-1" && targetAbsentAbilities.length > 0
        ? { absentAbilities: targetAbsentAbilities }
        : {}),
    }).state;
  }
  return state;
}

function request(): ExecuteCharacterTeamAfflictionAttackRequest {
  return {
    targetId: "target-1",
    conditionInstanceIdPrefix: "encounter:team-affliction:test",
    targetCharacter: character("target-1", []),
    members: [
      {
        participantId: "actor-1",
        powerId: "power-affliction-1",
        effectId: "aflicao",
        role: "main",
        character: character("actor-1"),
      },
      {
        participantId: "support-1",
        powerId: "power-affliction-1",
        effectId: "aflicao",
        role: "support",
        character: character("support-1"),
      },
    ],
  };
}

describe("character Team Attack with Affliction", () => {
  it("lists only ordinary Affliction variants with their resistance", () => {
    const supported = afflictionPower();
    const cumulative = afflictionPower({
      id: "cumulative",
      modifiers: [
        {
          id: "cumulative-1",
          modifierId: "cumulativo",
          modifier: {
            id: "cumulativo",
            name: "Cumulativo",
            type: "extra",
            costPerRank: 1,
            description: "",
          },
        },
      ],
    });

    expect(
      listCharacterTeamAfflictionAttackOptions({
        powers: [supported, cumulative],
      }),
    ).toEqual([
      {
        powerId: "power-affliction-1",
        effectId: "aflicao",
        label: "Pulso neural",
        rank: 3,
        range: "close",
        resistance: "vontade",
      },
    ]);
  });

  it("resolves one shared Affliction stage, schedules recovery and spends every member action", () => {
    const actor = character("actor-1");
    const support = character("support-1");
    const target = character("target-1", []);
    const before = {
      actor: structuredClone(actor),
      support: structuredClone(support),
      target: structuredClone(target),
    };
    const roll = vi
      .fn()
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(8);

    const result = executeCharacterTeamAfflictionAttack(
      coordinatedEncounter(),
      session(),
      {
        ...request(),
        targetCharacter: target,
        members: [
          { ...request().members[0], character: actor },
          { ...request().members[1], character: support },
        ],
      },
      roll,
    );

    expect(result.summary).toMatchObject({
      outcome: "hit",
      bonus: 5,
      resistance: {
        save: "vontade",
        outcome: "failed",
        difficultyClass: 18,
      },
      appliedStage: 2,
      target: { conditions: expect.arrayContaining(["Atordoado"]) },
      recoveryScheduled: true,
    });
    expect(result.encounter.actionsByParticipant["actor-1"].standard).toBe(0);
    expect(result.encounter.actionsByParticipant["support-1"].standard).toBe(0);
    expect(result.encounter.afflictionRecoverySchedule?.pending).toHaveLength(
      1,
    );
    expect(actor).toEqual(before.actor);
    expect(support).toEqual(before.support);
    expect(target).toEqual(before.target);
  });

  it("rejects a forged power before rolling", () => {
    const valid = request();
    const invalid: ExecuteCharacterTeamAfflictionAttackRequest = {
      ...valid,
      members: valid.members.map((member, index) =>
        index === 0 ? { ...member, powerId: "forged" } : member,
      ),
    };
    const roll = vi.fn().mockReturnValue(15);

    expect(() =>
      executeCharacterTeamAfflictionAttack(
        coordinatedEncounter(),
        session(),
        invalid,
        roll,
      ),
    ).toThrow("power was not found on the actor sheet");
    expect(roll).not.toHaveBeenCalled();
  });

  it("rejects mismatched per-degree conditions before rolling", () => {
    const valid = request();
    const invalid: ExecuteCharacterTeamAfflictionAttackRequest = {
      ...valid,
      members: valid.members.map((member, index) =>
        index === 1
          ? {
              ...member,
              character: character("support-1", [
                afflictionPower({
                  effectOptions: {
                    aflicao: {
                      aflicaoResistencia: "vontade",
                      aflicaoGrau1: "tonto",
                      aflicaoGrau2: "indefeso",
                      aflicaoGrau3: "incapacitado",
                    },
                  },
                }),
              ]),
            }
          : member,
      ),
    };
    const roll = vi.fn().mockReturnValue(15);

    expect(() =>
      executeCharacterTeamAfflictionAttack(
        coordinatedEncounter(),
        session(),
        invalid,
        roll,
      ),
    ).toThrow("conditions");
    expect(roll).not.toHaveBeenCalled();
  });

  it("reports canonical automatic failure without applying a condition", () => {
    const roll = vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(15);
    const result = executeCharacterTeamAfflictionAttack(
      coordinatedEncounter(),
      session(["PRO"]),
      request(),
      roll,
    );

    expect(result.summary).toMatchObject({
      outcome: "hit",
      automaticFailure: { save: "vontade", absentAbilities: ["PRO"] },
      appliedStage: null,
      recoveryScheduled: false,
      target: { conditions: [] },
    });
    expect(result.encounter.actionsByParticipant["actor-1"].standard).toBe(0);
    expect(result.encounter.actionsByParticipant["support-1"].standard).toBe(0);
    expect(roll).toHaveBeenCalledTimes(2);
  });
});
