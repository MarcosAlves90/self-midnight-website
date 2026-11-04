import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import type { Power } from "@/modules/powers";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import {
  executeCharacterDamageCloseConeArea,
  listCharacterDamageCloseConeAreaOptions,
} from "./execute-character-damage-close-cone-area";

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

function coneDamagePower(selective = false, includeSelf = false): Power {
  return {
    id: "close-cone-damage",
    name: "Sopro Ígneo",
    rank: 5,
    descriptors: [],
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
        options: { areaShape: "cone" },
      },
      ...(selective
        ? [
            {
              id: "selective-1",
              modifierId: "seletivo",
              modifier: {
                id: "seletivo",
                name: "Seletivo",
                type: "extra" as const,
                costPerRank: 1,
                description: "",
              },
            },
          ]
        : []),
      ...(includeSelf
        ? [
            {
              id: "include-self-1",
              modifierId: "afeta-usuario",
              modifier: {
                id: "afeta-usuario",
                name: "Afeta Usuário",
                type: "extra" as const,
                costPerRank: 1,
                description: "",
              },
            },
          ]
        : []),
    ],
    effects: [
      {
        id: "dano",
        name: "Dano",
        baseCost: 1,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "perto",
        duration: "instantaneo",
      },
    ],
  };
}

function character(
  id: string,
  powers: readonly Power[] = [],
): CharacterDocument {
  return {
    id: "char-" + id,
    userId: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes: structuredClone(attributes),
    skills: [],
    powers: [...powers],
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

function encounterWithPositions() {
  let state = createEncounterState("encounter");
  for (const [id, initiative, position] of [
    ["actor", 40, { x: 0, y: 0 }],
    ["near", 30, { x: 30, y: 15 }],
    ["edge", 20, { x: 60, y: 30 }],
    ["outside", 10, { x: 30, y: 16 }],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id,
        label: id,
        initiative,
        characterId: "char-" + id,
        position,
      },
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function session() {
  let state = createSessionState();
  for (const id of ["actor", "near", "edge", "outside"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return state;
}

describe("character Close Cone Damage Area", () => {
  it("derives the actor origin, inclusive planar Cone membership and Close self-immunity", () => {
    const power = coneDamagePower();
    const roll = vi.fn().mockReturnValue(1);
    const result = executeCharacterDamageCloseConeArea(
      encounterWithPositions(),
      session(),
      {
        actorId: "actor",
        powerId: power.id,
        effectId: "dano",
        direction: { x: 1, y: 0 },
        actorCharacter: character("actor", [power]),
        targetCharacters: {
          near: character("near"),
          edge: character("edge"),
          outside: character("outside"),
        },
      },
      roll,
    );

    expect(
      listCharacterDamageCloseConeAreaOptions(character("actor", [power])),
    ).toEqual([
      {
        powerId: power.id,
        effectId: "dano",
        label: "Sopro Ígneo",
        rank: 5,
        range: "close",
        areaShape: "cone",
        widthFeet: 60,
        lengthFeet: 60,
        includeSelf: false,
      },
    ]);
    expect(result.summary).toMatchObject({
      mode: "area-close-cone",
      origin: { x: 0, y: 0 },
      direction: { x: 1, y: 0 },
      widthFeet: 60,
      lengthFeet: 60,
      includeSelf: false,
    });
    expect(
      result.summary.targets.map((target) => [
        target.targetId,
        target.selected,
      ]),
    ).toEqual([
      ["near", true],
      ["edge", true],
      ["outside", false],
    ]);
    expect(
      result.summary.targets.some((target) => target.targetId === "actor"),
    ).toBe(false);
    expect(roll).toHaveBeenCalledTimes(4);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("rejects a zero direction before consuming the action or rolling", () => {
    const power = coneDamagePower();
    const roll = vi.fn().mockReturnValue(1);
    const encounter = encounterWithPositions();

    expect(() =>
      executeCharacterDamageCloseConeArea(
        encounter,
        session(),
        {
          actorId: "actor",
          powerId: power.id,
          effectId: "dano",
          direction: { x: 0, y: 0 },
          actorCharacter: character("actor", [power]),
          targetCharacters: {
            near: character("near"),
            edge: character("edge"),
            outside: character("outside"),
          },
        },
        roll,
      ),
    ).toThrow(/direction/i);
    expect(roll).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant.actor.standard).toBe(1);
  });

  it("does not expose Selective in the unsupported Close Cone profile", () => {
    expect(
      listCharacterDamageCloseConeAreaOptions(
        character("actor", [coneDamagePower(true)]),
      ),
    ).toEqual([]);
  });

  it("includes the actor only with Include Self and resolves it from actorCharacter", () => {
    const power = coneDamagePower(false, true);
    const actorCharacter = character("actor", [power]);
    const roll = vi.fn().mockReturnValue(1);
    const result = executeCharacterDamageCloseConeArea(
      encounterWithPositions(),
      session(),
      {
        actorId: "actor",
        powerId: power.id,
        effectId: "dano",
        direction: { x: 1, y: 0 },
        actorCharacter,
        targetCharacters: {
          near: character("near"),
          edge: character("edge"),
          outside: character("outside"),
        },
      },
      roll,
    );

    expect(
      listCharacterDamageCloseConeAreaOptions(character("actor", [power])),
    ).toMatchObject([{ includeSelf: true }]);
    expect(result.summary).toMatchObject({ includeSelf: true });
    expect(
      result.summary.targets.map((target) => [
        target.targetId,
        target.selected,
      ]),
    ).toEqual([
      ["actor", true],
      ["near", true],
      ["edge", true],
      ["outside", false],
    ]);
    expect(result.summary.targets[0]).toMatchObject({
      targetId: "actor",
      selected: true,
      dodge: { outcome: "failed" },
      resistance: { outcome: "failed" },
    });
    expect(roll).toHaveBeenCalledTimes(6);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });
});
