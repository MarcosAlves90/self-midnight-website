import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import {
  executeCharacterWeakenAttack,
  listCharacterWeakenAttackOptions,
} from "./execute-character-weaken-attack";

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

function character(powers: Power[]): CharacterDocument {
  return {
    id: "char-actor",
    userId: "actor",
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: {
      name: "Actor",
      heroName: "Actor",
    } as CharacterDocument["identity"],
    attributes: structuredClone(attributes),
    skills: [],
    powers,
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
      participant: { id, label: id, initiative, characterId: `char-${id}` },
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

describe("character Weaken encounter integration", () => {
  it("lists only supported ordinary close/ranged Weaken attacks", () => {
    const supported = weakenPower();
    const multiattack = weakenPower({
      id: "power-multiattack-weaken-1",
      modifiers: [
        {
          id: "multiattack-weaken-1",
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
      listCharacterWeakenAttackOptions(character([supported, multiattack])),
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

  it("derives close attack and resistance, persists only transient weakening, and spends the standard action", () => {
    const roll = vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(1);
    const result = executeCharacterWeakenAttack(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "power-weaken-1",
        effectId: "enfraquecer",
        actorCharacter: character([weakenPower()]),
        targetCharacter: character([]),
      },
      roll,
    );

    expect(result.summary).toMatchObject({
      outcome: "hit",
      attackTotal: 17,
      defenseClass: 15,
      resistance: {
        save: "fortitude",
        outcome: "failed",
        total: 3,
        difficultyClass: 15,
      },
      lostPoints: 5,
      target: {
        traitId: "forca",
        weakenedPoints: 5,
        weakenedMaximum: 5,
      },
    });
    expect(result.session.participants.target?.weakenedTraits).toEqual([
      expect.objectContaining({
        traitId: "forca",
        points: 5,
        maximum: 5,
      }),
    ]);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.encounter.participants.actor).toBeDefined();
  });

  it("does not roll resistance or mutate the target when the attack misses", () => {
    const roll = vi.fn().mockReturnValueOnce(1);
    const result = executeCharacterWeakenAttack(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "power-weaken-1",
        effectId: "enfraquecer",
        actorCharacter: character([weakenPower()]),
        targetCharacter: character([]),
      },
      roll,
    );

    expect(result.summary.outcome).toBe("miss");
    expect(result.summary.resistance).toBeUndefined();
    expect(result.summary.lostPoints).toBe(0);
    expect(result.session.participants.target?.weakenedTraits ?? []).toEqual(
      [],
    );
    expect(roll).toHaveBeenCalledTimes(1);
  });

  it("rejects an attack from outside the active turn before rolling", () => {
    const roll = vi.fn();
    expect(() =>
      executeCharacterWeakenAttack(
        startedEncounter(),
        session(),
        {
          actorId: "target",
          targetId: "actor",
          powerId: "power-weaken-1",
          effectId: "enfraquecer",
          actorCharacter: character([weakenPower()]),
          targetCharacter: character([]),
        },
        roll,
      ),
    ).toThrow(/active participant/i);
    expect(roll).not.toHaveBeenCalled();
  });
});
