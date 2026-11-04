import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import {
  executeCharacterTeamWeakenAttack,
  listCharacterTeamWeakenAttackOptions,
  type ExecuteCharacterTeamWeakenAttackRequest,
} from "./execute-character-team-weaken-attack";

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

function weakenPower(overrides: Partial<Power> = {}): Power {
  return {
    id: "power-weaken-1",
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

function character(
  id: string,
  powers: Power[] = [weakenPower()],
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

function session() {
  let state = createSessionState();
  for (const id of ["actor-1", "support-1", "target-1"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return state;
}

function request(): ExecuteCharacterTeamWeakenAttackRequest {
  return {
    targetId: "target-1",
    targetCharacter: character("target-1", []),
    members: [
      {
        participantId: "actor-1",
        powerId: "power-weaken-1",
        effectId: "enfraquecer",
        role: "main",
        character: character("actor-1"),
      },
      {
        participantId: "support-1",
        powerId: "power-weaken-1",
        effectId: "enfraquecer",
        role: "support",
        character: character("support-1"),
      },
    ],
  };
}

describe("character Team Attack with Weaken", () => {
  it("lists only ordinary Weaken variants with their target trait and resistance", () => {
    const supported = weakenPower();
    const multiattack = weakenPower({
      id: "multiattack",
      modifiers: [
        {
          id: "multiattack-1",
          modifierId: "multiataque",
          modifier: {
            id: "multiataque",
            name: "Multiataque",
            type: "extra",
            costPerRank: 1,
            description: "",
          },
        },
      ],
    });

    expect(
      listCharacterTeamWeakenAttackOptions({
        powers: [supported, multiattack],
      }),
    ).toEqual([
      {
        powerId: "power-weaken-1",
        effectId: "enfraquecer",
        label: "Dreno de força",
        rank: 5,
        range: "close",
        targetTrait: "forca",
        resistance: "fortitude",
      },
    ]);
  });

  it("resolves one shared Weaken resistance and spends every member action", () => {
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
      .mockReturnValueOnce(1);

    const result = executeCharacterTeamWeakenAttack(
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
        save: "fortitude",
        outcome: "failed",
        difficultyClass: 20,
      },
      lostPoints: 5,
      target: { traitId: "forca", weakenedPoints: 5 },
    });
    expect(result.encounter.actionsByParticipant["actor-1"].standard).toBe(0);
    expect(result.encounter.actionsByParticipant["support-1"].standard).toBe(0);
    expect(actor).toEqual(before.actor);
    expect(support).toEqual(before.support);
    expect(target).toEqual(before.target);
  });

  it("rejects a forged power before rolling", () => {
    const valid = request();
    const invalid: ExecuteCharacterTeamWeakenAttackRequest = {
      ...valid,
      members: valid.members.map((member, index) =>
        index === 0 ? { ...member, powerId: "forged" } : member,
      ),
    };
    const roll = vi.fn().mockReturnValue(15);

    expect(() =>
      executeCharacterTeamWeakenAttack(
        coordinatedEncounter(),
        session(),
        invalid,
        roll,
      ),
    ).toThrow("power was not found on the actor sheet");
    expect(roll).not.toHaveBeenCalled();
  });

  it("rejects mismatched target traits before rolling", () => {
    const valid = request();
    const invalid: ExecuteCharacterTeamWeakenAttackRequest = {
      ...valid,
      members: valid.members.map((member, index) =>
        index === 1
          ? {
              ...member,
              character: character("support-1", [
                weakenPower({
                  effectOptions: {
                    enfraquecer: {
                      enfraquecerResistencia: "fortitude",
                      enfraquecerAlvo: "destreza",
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
      executeCharacterTeamWeakenAttack(
        coordinatedEncounter(),
        session(),
        invalid,
        roll,
      ),
    ).toThrow("target trait");
    expect(roll).not.toHaveBeenCalled();
  });
});
