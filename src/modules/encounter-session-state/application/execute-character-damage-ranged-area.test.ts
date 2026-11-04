import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import type { Power } from "@/modules/powers";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import {
  executeCharacterDamageRangedArea,
  listCharacterDamageRangedAreaOptions,
} from "./execute-character-damage-ranged-area";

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

function rangedDamageAreaPower(
  overrides: Partial<Power> = {},
  selective = false,
  includeSelf = false,
): Power {
  return {
    id: "ranged-burst-damage",
    name: "Explosão Distante",
    rank: 4,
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
        range: "distancia",
        duration: "instantaneo",
      },
    ],
    ...overrides,
  };
}

function character(
  id: string,
  powers: readonly Power[] = [],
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
    ["actor", 30, { x: 0, y: 0 }],
    ["near", 20, { x: 35, y: 0 }],
    ["far", 10, { x: 56, y: 0 }],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id,
        label: id,
        initiative,
        characterId: `char-${id}`,
        position,
      },
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function session() {
  let state = createSessionState();
  for (const id of ["actor", "near", "far"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return state;
}

function execute(
  origin: { x: number; y: number },
  rollD20 = vi.fn().mockReturnValue(20),
) {
  const power = rangedDamageAreaPower();
  return {
    power,
    rollD20,
    result: executeCharacterDamageRangedArea(
      encounterWithPositions(),
      session(),
      {
        actorId: "actor",
        powerId: power.id,
        effectId: "dano",
        origin,
        actorCharacter: character("actor", [power]),
        targetCharacters: {
          near: character("near"),
          far: character("far"),
        },
      },
      rollD20,
    ),
  };
}

describe("character Ranged Burst Damage Area", () => {
  it("validates the ranged origin and includes the actor in the server-derived Burst", () => {
    const { result, rollD20 } = execute({ x: 25, y: 0 });

    expect(
      listCharacterDamageRangedAreaOptions(
        character("actor", [result.engine.request.power]),
      ),
    ).toEqual([
      {
        powerId: "ranged-burst-damage",
        effectId: "dano",
        label: "Explosão Distante",
        rank: 4,
        range: "ranged",
        areaShape: "burst",
        rangeFeet: 100,
        radiusFeet: 30,
      },
    ]);
    expect(result.summary).toMatchObject({
      mode: "area-ranged-burst",
      origin: { x: 25, y: 0 },
      rangeFeet: 100,
      radiusFeet: 30,
    });
    expect(
      result.summary.targets.map((target) => [
        target.targetId,
        target.selected,
      ]),
    ).toEqual([
      ["actor", true],
      ["near", true],
      ["far", false],
    ]);
    expect(rollD20).toHaveBeenCalledTimes(4);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("rejects an origin outside the actor's derived short range before mutation or rolls", () => {
    const rollD20 = vi.fn();

    expect(() => execute({ x: 101, y: 0 }, rollD20)).toThrow(/range/i);
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("does not expose Selective in the unsupported Ranged Burst profile", () => {
    expect(
      listCharacterDamageRangedAreaOptions(
        character("actor", [rangedDamageAreaPower({}, true)]),
      ),
    ).toEqual([]);
  });

  it("does not expose Include Self in the unsupported Ranged Burst profile", () => {
    expect(
      listCharacterDamageRangedAreaOptions(
        character("actor", [rangedDamageAreaPower({}, false, true)]),
      ),
    ).toEqual([]);
  });
});
