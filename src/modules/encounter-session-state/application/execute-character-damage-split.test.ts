import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import {
  executeCharacterDamageSplit,
  listCharacterDamageSplitOptions,
} from "./execute-character-damage-split";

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

const splitModifier = {
  id: "split-damage-1",
  modifierId: "dividido",
  modifier: {
    id: "dividido",
    name: "Dividido",
    type: "extra" as const,
    costPerRank: 1,
    isFlat: true,
    description: "Divide o efeito entre alvos.",
  },
};

function splitDamagePower(overrides: Partial<Power> = {}): Power {
  return {
    id: "power-split-damage-1",
    name: "Rajada dividida",
    rank: 5,
    descriptors: [],
    modifiers: [splitModifier],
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

function character(
  id: string,
  powers: Power[] = [],
  defenseOverrides: Partial<CharacterDocument["defenses"]> = {},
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
    advantages: [],
    status: { powerLevel: 10, extraPoints: 0 },
    defenses: {
      aparar: 0,
      esquiva: 0,
      fortitude: 0,
      resistencia: 0,
      vontade: 0,
      ...defenseOverrides,
    },
    customDescriptors: [],
  };
}

function startedEncounter(targetCount = 2) {
  let state = createEncounterState("encounter");
  const participants = [
    ["actor", 30],
    ["target-1", 20],
    ["target-2", 10],
    ["target-3", 5],
  ] as const;
  for (const [id, initiative] of participants.slice(0, targetCount + 1)) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id, label: id, initiative, characterId: `char-${id}` },
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function session(targetCount = 2) {
  let state = createSessionState();
  const ids = ["actor", "target-1", "target-2", "target-3"].slice(
    0,
    targetCount + 1,
  );
  for (const id of ids) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return state;
}

function targetCharacters(targetCount = 2) {
  return Object.fromEntries(
    ["target-1", "target-2", "target-3"]
      .slice(0, targetCount)
      .map((id) => [id, character(id)]),
  );
}

describe("character Split Damage encounter integration", () => {
  it("lists only supported Split Damage variants", () => {
    expect(
      listCharacterDamageSplitOptions({
        powers: [
          splitDamagePower(),
          splitDamagePower({
            id: "power-split-multiattack-damage-1",
            modifiers: [
              splitModifier,
              {
                ...splitModifier,
                id: "multiattack-1",
                modifierId: "multiataque",
              },
            ],
          }),
        ],
      }),
    ).toEqual([
      {
        powerId: "power-split-damage-1",
        effectId: "dano",
        label: "Rajada dividida",
        rank: 5,
        splitRank: 1,
        maxTargets: 2,
        range: "ranged",
      },
    ]);
  });

  it("resolves allocated ranks independently and spends one action", () => {
    const actor = character("actor", [splitDamagePower()]);
    const targetOne = character("target-1");
    const targetTwo = character("target-2", [], { esquiva: 20 });
    const actorBefore = structuredClone(actor);
    const targetOneBefore = structuredClone(targetOne);
    const targetTwoBefore = structuredClone(targetTwo);
    const roll = vi
      .fn()
      .mockReturnValueOnce(19)
      .mockReturnValueOnce(1);

    const result = executeCharacterDamageSplit(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetIds: ["target-1", "target-2"],
        targetRanks: [2, 3],
        powerId: "power-split-damage-1",
        effectId: "dano",
        actorCharacter: actor,
        targetCharacters: { "target-1": targetOne, "target-2": targetTwo },
      },
      roll,
    );

    expect(result.summary).toMatchObject({
      mode: "split",
      targetIds: ["target-1", "target-2"],
      targetRanks: [2, 3],
      attacks: [
        {
          targetId: "target-1",
          rank: 2,
          outcome: "hit",
          defenseClass: 13,
          resistance: {
            outcome: "failed",
            difficultyClass: 17,
          },
        },
        { targetId: "target-2", rank: 3, outcome: "miss" },
      ],
    });
    expect(result.session.participants["target-1"]?.temporaryModifiers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: "damage-resistance",
          value: -1,
        }),
      ]),
    );
    expect(result.session.participants["target-2"]?.conditions ?? []).toEqual(
      [],
    );
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(actor).toEqual(actorBefore);
    expect(targetOne).toEqual(targetOneBefore);
    expect(targetTwo).toEqual(targetTwoBefore);
    expect(roll).toHaveBeenCalledTimes(2);
  });

  it("rejects invalid allocation and capacity before rolling", () => {
    const roll = vi.fn().mockReturnValue(20);
    const request = {
      actorId: "actor",
      targetIds: ["target-1", "target-2"],
      targetRanks: [1, 1],
      powerId: "power-split-damage-1",
      effectId: "dano",
      actorCharacter: character("actor", [splitDamagePower()]),
      targetCharacters: targetCharacters(),
    };

    expect(() =>
      executeCharacterDamageSplit(startedEncounter(), session(), request, roll),
    ).toThrow("target ranks must equal effect rank");
    expect(roll).not.toHaveBeenCalled();

    expect(() =>
      executeCharacterDamageSplit(
        startedEncounter(3),
        session(3),
        {
          ...request,
          targetIds: ["target-1", "target-2", "target-3"],
          targetRanks: [1, 2, 2],
          targetCharacters: targetCharacters(3),
        },
        roll,
      ),
    ).toThrow("target count exceeds split capacity");
    expect(roll).not.toHaveBeenCalled();
  });
});
