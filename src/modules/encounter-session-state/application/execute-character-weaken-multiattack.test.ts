import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import {
  executeCharacterWeakenMultiattack,
  listCharacterWeakenMultiattackOptions,
} from "./execute-character-weaken-multiattack";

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
    id: "power-multiattack-weaken-1",
    name: "Dreno em rajada",
    rank: 5,
    descriptors: [],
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

function character(id: string, powers: Power[] = []): CharacterDocument {
  return {
    id: `char-${id}`,
    userId: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: {
      name: id,
      heroName: id,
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
    ["actor", 30],
    ["target-1", 20],
    ["target-2", 10],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id, label: id, initiative, characterId: `char-${id}` },
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function session(targetOneAbsentFortitude = false) {
  let state = createSessionState();
  for (const id of ["actor", "target-1", "target-2"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
      ...(targetOneAbsentFortitude && id === "target-1"
        ? { absentAbilities: ["VIG"] as const }
        : {}),
    }).state;
  }
  return state;
}

describe("character Multiattack Weaken encounter integration", () => {
  it("lists only supported Multiattack Weaken variants", () => {
    expect(
      listCharacterWeakenMultiattackOptions({
        powers: [
          weakenPower(),
          weakenPower({
            id: "power-ordinary-weaken-1",
            modifiers: [],
          }),
        ],
      }),
    ).toEqual([
      {
        powerId: "power-multiattack-weaken-1",
        effectId: "enfraquecer",
        label: "Dreno em rajada",
        rank: 5,
        range: "close",
        targetTrait: "forca",
        resistance: "fortitude",
      },
    ]);
  });

  it("resolves each target independently, applies the target-count penalty, and spends one action", () => {
    const actor = character("actor", [weakenPower()]);
    const targetOne = character("target-1");
    const targetTwo = character("target-2");
    const actorBefore = structuredClone(actor);
    const targetOneBefore = structuredClone(targetOne);
    const targetTwoBefore = structuredClone(targetTwo);
    const roll = vi
      .fn()
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(1);

    const result = executeCharacterWeakenMultiattack(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetIds: ["target-1", "target-2"],
        powerId: "power-multiattack-weaken-1",
        effectId: "enfraquecer",
        actorCharacter: actor,
        targetCharacters: {
          "target-1": targetOne,
          "target-2": targetTwo,
        },
      },
      roll,
    );

    expect(result.summary).toMatchObject({
      mode: "multiattack",
      targetIds: ["target-1", "target-2"],
      attacks: [
        {
          targetId: "target-1",
          outcome: "hit",
          defenseClass: 15,
          resistance: {
            save: "fortitude",
            outcome: "failed",
            difficultyClass: 15,
          },
          lostPoints: 5,
        },
        {
          targetId: "target-2",
          outcome: "miss",
          lostPoints: 0,
        },
      ],
    });
    expect(result.summary.attacks[0]?.attackTotal).toBe(23);
    expect(result.session.participants["target-1"]?.weakenedTraits).toEqual([
      expect.objectContaining({ traitId: "forca", points: 5, maximum: 5 }),
    ]);
    expect(
      result.session.participants["target-2"]?.weakenedTraits ?? [],
    ).toEqual([]);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(actor).toEqual(actorBefore);
    expect(targetOne).toEqual(targetOneBefore);
    expect(targetTwo).toEqual(targetTwoBefore);
    expect(roll).toHaveBeenCalledTimes(3);
  });

  it("rejects duplicate targets before rolling or consuming the action", () => {
    const roll = vi.fn().mockReturnValue(20);

    expect(() =>
      executeCharacterWeakenMultiattack(
        startedEncounter(),
        session(),
        {
          actorId: "actor",
          targetIds: ["target-1", "target-1"],
          powerId: "power-multiattack-weaken-1",
          effectId: "enfraquecer",
          actorCharacter: character("actor", [weakenPower()]),
          targetCharacters: { "target-1": character("target-1") },
        },
        roll,
      ),
    ).toThrow("target ids must be unique");
    expect(roll).not.toHaveBeenCalled();
  });

  it("preserves automatic failure per target and continues resolving later targets", () => {
    const roll = vi
      .fn()
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(1);

    const result = executeCharacterWeakenMultiattack(
      startedEncounter(),
      session(true),
      {
        actorId: "actor",
        targetIds: ["target-1", "target-2"],
        powerId: "power-multiattack-weaken-1",
        effectId: "enfraquecer",
        actorCharacter: character("actor", [weakenPower()]),
        targetCharacters: {
          "target-1": character("target-1"),
          "target-2": character("target-2"),
        },
      },
      roll,
    );

    expect(result.summary.attacks[0]).toMatchObject({
      targetId: "target-1",
      outcome: "automatic-failure",
      lostPoints: 0,
      automaticFailure: {
        outcome: "failed",
        absentAbilities: ["VIG"],
      },
    });
    expect(result.summary.attacks[1]).toMatchObject({
      targetId: "target-2",
      outcome: "hit",
      lostPoints: 5,
    });
    expect(
      result.session.participants["target-1"]?.weakenedTraits ?? [],
    ).toEqual([]);
    expect(roll).toHaveBeenCalledTimes(3);
  });
});
