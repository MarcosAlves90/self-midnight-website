import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import {
  executeCharacterTeamDamageAttack,
  listCharacterTeamDamageAttackOptions,
  type ExecuteCharacterTeamDamageAttackRequest,
} from "./execute-character-team-damage-attack";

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

function damagePower(overrides: Partial<Power> = {}): Power {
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
    ...overrides,
  };
}

function character(id: string, power = damagePower()): CharacterDocument {
  return {
    id: `char-${id}`,
    userId: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes: structuredClone(attributes),
    skills: [],
    powers: [power],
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

function request(): ExecuteCharacterTeamDamageAttackRequest {
  return {
    targetId: "target-1",
    targetCharacter: character("target-1"),
    members: [
      {
        participantId: "actor-1",
        powerId: "blast",
        effectId: "dano",
        role: "main",
        character: character("actor-1"),
      },
      {
        participantId: "support-1",
        powerId: "blast",
        effectId: "dano",
        role: "support",
        character: character("support-1"),
      },
    ],
  };
}

describe("character Team Attack with Damage", () => {
  it("lists only ordinary instant Damage variants", () => {
    const supported = damagePower();
    const area = damagePower({
      id: "area",
      modifiers: [
        {
          id: "area-1",
          modifierId: "area",
          modifier: {
            id: "area",
            name: "Área",
            type: "extra",
            costPerRank: 1,
            description: "",
          },
        },
      ],
    });

    expect(
      listCharacterTeamDamageAttackOptions({ powers: [supported, area] }),
    ).toEqual([
      {
        powerId: "blast",
        effectId: "dano",
        label: "Rajada",
        rank: 5,
        range: "ranged",
      },
    ]);
  });

  it("resolves one shared Damage resistance with the Team Attack bonus", () => {
    const rollD20 = vi
      .fn()
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(1);

    const result = executeCharacterTeamDamageAttack(
      coordinatedEncounter(),
      session(),
      request(),
      rollD20,
    );

    expect(result.summary.outcome).toBe("hit");
    expect(result.summary.bonus).toBe(2);
    expect(result.summary.resistance).toMatchObject({
      outcome: "failed",
      difficultyClass: 22,
    });
    expect(result.summary.target.damageResistancePenalty).toBe(-1);
    expect(result.summary.target.conditions).toEqual(
      expect.arrayContaining(["Incapacitado"]),
    );
    expect(result.encounter.actionsByParticipant["actor-1"].standard).toBe(0);
    expect(result.encounter.actionsByParticipant["support-1"].standard).toBe(0);
    expect(rollD20).toHaveBeenCalledTimes(3);
  });

  it("rejects a power id that is not present on the linked actor sheet", () => {
    const valid = request();
    const forged: ExecuteCharacterTeamDamageAttackRequest = {
      ...valid,
      members: valid.members.map((member, index) =>
        index === 0 ? { ...member, powerId: "forged-power" } : member,
      ),
    };
    const rollD20 = vi.fn().mockReturnValue(15);

    expect(() =>
      executeCharacterTeamDamageAttack(
        coordinatedEncounter(),
        session(),
        forged,
        rollD20,
      ),
    ).toThrow("power was not found on the actor sheet");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects a target that is also selected as a Team Attack member", () => {
    const valid = request();
    const rollD20 = vi.fn().mockReturnValue(15);

    expect(() =>
      executeCharacterTeamDamageAttack(
        coordinatedEncounter(),
        session(),
        {
          ...valid,
          targetId: "support-1",
          targetCharacter: character("support-1"),
        },
        rollD20,
      ),
    ).toThrow("target must not be a member");
    expect(rollD20).not.toHaveBeenCalled();
  });
});
