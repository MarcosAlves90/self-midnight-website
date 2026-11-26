import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import {
  executeCharacterDamageAttack,
  listCharacterDamageAttackOptions,
} from "./execute-character-damage-attack";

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

function startedEncounter() {
  let state = createEncounterState("encounter");
  for (const [id, initiative] of [
    ["actor", 20],
    ["target", 10],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id,
        label: id,
        initiative,
        characterId: `char-${id}`,
        position: id === "actor" ? { x: 0, y: 0 } : { x: 3, y: 4 },
      },
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function session() {
  let state = createSessionState();
  for (const id of ["actor", "target"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return state;
}

describe("character Damage encounter integration", () => {
  it("lists only supported ordinary Damage variants", () => {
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
    const actor = character("actor", supported);
    actor.powers.push(area);
    expect(listCharacterDamageAttackOptions(actor)).toEqual([
      {
        powerId: "blast",
        effectId: "dano",
        label: "Rajada",
        rank: 5,
        range: "ranged",
      },
    ]);
  });

  it("keeps Multiattack powers out of the ordinary single-target boundary", () => {
    const multiattack = damagePower({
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

    expect(listCharacterDamageAttackOptions({ powers: [multiattack] })).toEqual(
      [],
    );
  });

  it("keeps Split powers out of the ordinary single-target boundary", () => {
    const split = damagePower({
      modifiers: [
        {
          id: "split-1",
          modifierId: "dividido",
          modifier: {
            id: "dividido",
            name: "Dividido",
            type: "extra",
            costPerRank: 1,
            description: "",
          },
        },
      ],
    });

    expect(listCharacterDamageAttackOptions({ powers: [split] })).toEqual([]);
  });

  it("derives Dexterity, Accurate, Dodge DC and persists engine Damage consequences", () => {
    const power = damagePower({
      modifiers: [
        {
          id: "accurate-1",
          modifierId: "acurado",
          modifier: {
            id: "acurado",
            name: "Acurado",
            type: "extra",
            costPerRank: 1,
            isFlat: true,
            description: "",
          },
          options: { rank: 2 },
        },
      ],
    });
    const roll = vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(1);
    const result = executeCharacterDamageAttack(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "blast",
        effectId: "dano",
        actorCharacter: character("actor", power),
        targetCharacter: character("target"),
      },
      roll,
    );

    expect(result.summary.outcome).toBe("hit");
    expect(result.summary.attackTotal).toBe(20); // d20 12 + DES 4 + Accurate 4
    expect(result.summary.defenseClass).toBe(13); // base Dodge 3 + 10
    expect(result.summary.resistance?.difficultyClass).toBe(20);
    expect(result.summary.resistance).toMatchObject({
      outcome: "failed",
      total: 3,
      difficultyClass: 20,
    });
    expect(result.summary.target.damageResistancePenalty).toBe(-1);
    expect(result.session.participants.target.damage).toBe(0);
    expect(result.session.participants.target.temporaryModifiers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: "damage-resistance",
          value: -1,
          appliesTo: ["salvamento"],
        }),
      ]),
    );
    expect(result.session.participants.target.conditions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          conditionId: "incapacitado",
          source: "damage-resistance",
        }),
      ]),
    );
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("rejects attacks from a participant outside the active turn", () => {
    expect(() =>
      executeCharacterDamageAttack(startedEncounter(), session(), {
        actorId: "target",
        targetId: "actor",
        powerId: "blast",
        effectId: "dano",
        actorCharacter: character("target"),
        targetCharacter: character("actor"),
      }),
    ).toThrow(/active participant/i);
  });

  it("applies the Power Attack tradeoff to the attack and Toughness resistance", () => {
    const actor = character("actor");
    actor.attributes = actor.attributes.map((attribute) =>
      attribute.id === "DES" ? { ...attribute, value: 6 } : attribute,
    );
    actor.advantages = [
      {
        id: "advantage-power-attack",
        advantageId: "ataque_poderoso",
        ranks: 1,
      },
    ];
    const roll = vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(1);

    const result = executeCharacterDamageAttack(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "blast",
        effectId: "dano",
        powerAttackPenalty: 5,
        actorCharacter: actor,
        targetCharacter: character("target"),
      },
      roll,
    );

    expect(result.summary).toMatchObject({
      powerAttackPenalty: 5,
      effectiveDamageRank: 10,
      attackTotal: 13,
      resistance: { difficultyClass: 25 },
    });
  });

  it("rejects a Power Attack tradeoff beyond the unowned advantage before rolling", () => {
    const encounter = startedEncounter();
    const sessionState = session();
    const beforeEncounter = structuredClone(encounter);
    const beforeSession = structuredClone(sessionState);
    const actor = character("actor");
    actor.attributes = actor.attributes.map((attribute) =>
      attribute.id === "DES" ? { ...attribute, value: 6 } : attribute,
    );
    const roll = vi.fn().mockReturnValue(12);

    expect(() =>
      executeCharacterDamageAttack(
        encounter,
        sessionState,
        {
          actorId: "actor",
          targetId: "target",
          powerId: "blast",
          effectId: "dano",
          powerAttackPenalty: 3,
          actorCharacter: actor,
          targetCharacter: character("target"),
        },
        roll,
      ),
    ).toThrow(/Power Attack tradeoff/i);
    expect(roll).not.toHaveBeenCalled();
    expect(encounter).toEqual(beforeEncounter);
    expect(sessionState).toEqual(beforeSession);
  });

  it("Power Attack posture persists across later Damage attacks until the actor's next turn", () => {
    const actor = character("actor");
    actor.attributes = actor.attributes.map((attribute) =>
      attribute.id === "DES" ? { ...attribute, value: 6 } : attribute,
    );
    actor.advantages = [
      {
        id: "advantage-power-attack",
        advantageId: "ataque_poderoso",
        ranks: 1,
      },
    ];
    const initialEncounter = startedEncounter();
    const initialSession = session();
    const firstRoll = vi.fn().mockReturnValueOnce(18).mockReturnValueOnce(20);
    const first = executeCharacterDamageAttack(
      initialEncounter,
      initialSession,
      {
        actorId: "actor",
        targetId: "target",
        powerId: "blast",
        effectId: "dano",
        powerAttackPenalty: 2,
        actorCharacter: actor,
        targetCharacter: character("target"),
      },
      firstRoll,
    );

    expect(first.encounter.participants.actor).toMatchObject({
      powerAttackManeuver: { penalty: 2 },
    });
    expect(first.summary).toMatchObject({
      powerAttackPenalty: 2,
      effectiveDamageRank: 7,
    });

    const secondEncounter = {
      ...first.encounter,
      actionsByParticipant: {
        ...first.encounter.actionsByParticipant,
        actor: {
          ...first.encounter.actionsByParticipant.actor!,
          standard: 1,
        },
      },
    };
    const secondRoll = vi.fn().mockReturnValueOnce(18).mockReturnValueOnce(20);
    const second = executeCharacterDamageAttack(
      secondEncounter,
      first.session,
      {
        actorId: "actor",
        targetId: "target",
        powerId: "blast",
        effectId: "dano",
        actorCharacter: actor,
        targetCharacter: character("target"),
      },
      secondRoll,
    );
    expect(second.summary).toMatchObject({
      powerAttackPenalty: 2,
      effectiveDamageRank: 7,
    });

    const conflictingEncounter = {
      ...second.encounter,
      actionsByParticipant: {
        ...second.encounter.actionsByParticipant,
        actor: {
          ...second.encounter.actionsByParticipant.actor!,
          standard: 1,
        },
      },
    };
    const beforeConflict = structuredClone(conflictingEncounter);
    const conflictRoll = vi.fn().mockReturnValue(18);
    expect(() =>
      executeCharacterDamageAttack(
        conflictingEncounter,
        second.session,
        {
          actorId: "actor",
          targetId: "target",
          powerId: "blast",
          effectId: "dano",
          powerAttackPenalty: 0,
          actorCharacter: actor,
          targetCharacter: character("target"),
        },
        conflictRoll,
      ),
    ).toThrow(/Power Attack cannot be changed/i);
    expect(conflictRoll).not.toHaveBeenCalled();
    expect(conflictingEncounter).toEqual(beforeConflict);
  });
});

describe("direct Damage spatial validation", () => {
  const request = {
    actorId: "actor",
    targetId: "target",
    powerId: "blast",
    effectId: "dano",
    actorCharacter: character("actor"),
    targetCharacter: character("target"),
  };

  it.each([
    [125, 0],
    [126, -2],
    [250, -2],
    [251, -5],
    [500, -5],
  ])("uses the correct attack modifier at %i feet", (distance, penalty) => {
    const state = startedEncounter();
    const target = {
      ...state.participants.target!,
      position: { x: distance, y: 0 },
    };
    const roller = vi.fn().mockReturnValueOnce(19).mockReturnValueOnce(10);
    const result = executeCharacterDamageAttack(
      { ...state, participants: { ...state.participants, target } },
      session(),
      request,
      roller,
    );
    expect(result.summary.outcome).toBe("hit");
    expect(result.summary.attackTotal).toBe(19 + 4 + penalty);
    expect(result.summary.resistance?.difficultyClass).toBe(20);
    expect(roller).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["actor", undefined, /Posicione o atacante/],
    ["target", { x: 5, y: 0, z: 1 }, /Posicione o alvo/],
    ["target", { x: 501, y: 0 }, /fora de alcance/],
  ] as const)(
    "rejects %s %j without rolling or modifying state",
    (id, position, error) => {
      const state = startedEncounter();
      const actorOrTarget = { ...state.participants[id]!, position };
      const updated = {
        ...state,
        participants: { ...state.participants, [id]: actorOrTarget },
      };
      const liveSession = session();
      const before = structuredClone({ updated, liveSession });
      const creature = vi.fn(() => 10);
      expect(() =>
        executeCharacterDamageAttack(updated, liveSession, request, creature),
      ).toThrow(error);
      expect(creature).not.toHaveBeenCalled();
      expect({ updated, liveSession }).toEqual(before);
    },
  );
});
