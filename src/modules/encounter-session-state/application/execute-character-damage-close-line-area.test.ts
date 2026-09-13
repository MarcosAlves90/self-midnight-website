import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import type { Power } from "@/modules/powers";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import {
  executeCharacterDamageCloseLineArea,
  listCharacterDamageCloseLineAreaOptions,
} from "./execute-character-damage-close-line-area";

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

function lineDamagePower(
  areaApplications = 1,
  widthRank?: number,
  selective = false,
  includeSelf = false,
): Power {
  return {
    id: "close-line-damage",
    name: "Raio Ígneo",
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
        options: {
          areaShape: "line",
          ...(areaApplications === 1 ? {} : { rank: areaApplications }),
          ...(widthRank === undefined ? {} : { widthRank }),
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
    ["endpoint", 30, { x: 30, y: 3 }],
    ["outside-width", 20, { x: 30, y: 4 }],
    ["behind", 10, { x: -1, y: 0 }],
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

function encounterWithScaledLinePositions() {
  let state = createEncounterState("scaled-line-encounter");
  for (const [id, initiative, position] of [
    ["actor", 40, { x: 0, y: 0 }],
    ["length-edge", 30, { x: 60, y: 6 }],
    ["length-outside", 20, { x: 61, y: 0 }],
    ["width-outside", 10, { x: 30, y: 7 }],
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
  for (const id of ["actor", "endpoint", "outside-width", "behind"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return state;
}

function scaledLineSession() {
  let state = createSessionState();
  for (const id of [
    "actor",
    "length-edge",
    "length-outside",
    "width-outside",
  ]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return state;
}

describe("character Close Line Damage Area", () => {
  it("derives canonical planar membership and excludes the Close actor", () => {
    const power = lineDamagePower();
    const roll = vi.fn().mockReturnValue(1);
    const result = executeCharacterDamageCloseLineArea(
      encounterWithPositions(),
      session(),
      {
        actorId: "actor",
        powerId: power.id,
        effectId: "dano",
        direction: { x: 1, y: 0 },
        actorCharacter: character("actor", [power]),
        targetCharacters: {
          endpoint: character("endpoint"),
          "outside-width": character("outside-width"),
          behind: character("behind"),
        },
      },
      roll,
    );

    expect(
      listCharacterDamageCloseLineAreaOptions(character("actor", [power])),
    ).toEqual([
      {
        powerId: power.id,
        effectId: "dano",
        label: "Raio Ígneo",
        rank: 5,
        range: "close",
        areaShape: "line",
        areaApplications: 1,
        widthRank: 0,
        lengthRank: 0,
        widthFeet: 6,
        lengthFeet: 30,
        includeSelf: false,
      },
    ]);
    expect(result.summary).toMatchObject({
      mode: "area-close-line",
      origin: { x: 0, y: 0 },
      direction: { x: 1, y: 0 },
      widthFeet: 6,
      lengthFeet: 30,
      includeSelf: false,
    });
    expect(
      result.summary.targets.map((target) => [
        target.targetId,
        target.selected,
      ]),
    ).toEqual([
      ["endpoint", true],
      ["outside-width", false],
      ["behind", false],
    ]);
    expect(
      result.summary.targets.some((target) => target.targetId === "actor"),
    ).toBe(false);
    expect(roll).toHaveBeenCalledTimes(2);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it.each([
    [1, undefined, 0, 0, 6, 30, [false, false, false]],
    [3, undefined, 0, 2, 6, 120, [false, true, false]],
    [3, 1, 1, 1, 12, 60, [true, false, false]],
    [3, 2, 2, 0, 24, 30, [false, false, true]],
  ] as const)(
    "derives Line dimensions from %s Area applications and width rank %s",
    (
      areaApplications,
      widthRank,
      expectedWidthRank,
      expectedLengthRank,
      widthFeet,
      lengthFeet,
      expectedSelected,
    ) => {
      const power = lineDamagePower(areaApplications, widthRank);
      const result = executeCharacterDamageCloseLineArea(
        encounterWithScaledLinePositions(),
        scaledLineSession(),
        {
          actorId: "actor",
          powerId: power.id,
          effectId: "dano",
          direction: { x: 1, y: 0 },
          actorCharacter: character("actor", [power]),
          targetCharacters: {
            "length-edge": character("length-edge"),
            "length-outside": character("length-outside"),
            "width-outside": character("width-outside"),
          },
        },
        vi.fn().mockReturnValue(1),
      );

      expect(
        listCharacterDamageCloseLineAreaOptions(character("actor", [power]))[0],
      ).toMatchObject({
        areaApplications,
        widthRank: expectedWidthRank,
        lengthRank: expectedLengthRank,
        widthFeet,
        lengthFeet,
      });
      expect(result.summary).toMatchObject({
        areaApplications,
        widthRank: expectedWidthRank,
        lengthRank: expectedLengthRank,
        widthFeet,
        lengthFeet,
      });
      expect(result.summary.targets.map((target) => target.selected)).toEqual(
        expectedSelected,
      );
    },
  );

  it("rejects a Line width rank outside the purchased Area budget before action or rolls", () => {
    const power = lineDamagePower(2, 2);
    const roll = vi.fn().mockReturnValue(1);
    const encounter = encounterWithPositions();

    expect(() =>
      executeCharacterDamageCloseLineArea(
        encounter,
        session(),
        {
          actorId: "actor",
          powerId: power.id,
          effectId: "dano",
          direction: { x: 1, y: 0 },
          actorCharacter: character("actor", [power]),
          targetCharacters: {
            endpoint: character("endpoint"),
            "outside-width": character("outside-width"),
            behind: character("behind"),
          },
        },
        roll,
      ),
    ).toThrow(/width rank/i);
    expect(roll).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant.actor.standard).toBe(1);
  });

  it("rejects a zero direction before consuming the action or rolling", () => {
    const power = lineDamagePower();
    const roll = vi.fn().mockReturnValue(1);
    const encounter = encounterWithPositions();

    expect(() =>
      executeCharacterDamageCloseLineArea(
        encounter,
        session(),
        {
          actorId: "actor",
          powerId: power.id,
          effectId: "dano",
          direction: { x: 0, y: 0 },
          actorCharacter: character("actor", [power]),
          targetCharacters: {
            endpoint: character("endpoint"),
            "outside-width": character("outside-width"),
            behind: character("behind"),
          },
        },
        roll,
      ),
    ).toThrow(/direction/i);
    expect(roll).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant.actor.standard).toBe(1);
  });

  it("does not expose Selective in the unsupported Close Line profile", () => {
    expect(
      listCharacterDamageCloseLineAreaOptions(
        character("actor", [lineDamagePower(1, undefined, true)]),
      ),
    ).toEqual([]);
  });

  it("includes the actor only with Include Self and resolves it from actorCharacter", () => {
    const power = lineDamagePower(1, undefined, false, true);
    const actorCharacter = character("actor", [power]);
    const roll = vi.fn().mockReturnValue(1);
    const result = executeCharacterDamageCloseLineArea(
      encounterWithPositions(),
      session(),
      {
        actorId: "actor",
        powerId: power.id,
        effectId: "dano",
        direction: { x: 1, y: 0 },
        actorCharacter,
        targetCharacters: {
          endpoint: character("endpoint"),
          "outside-width": character("outside-width"),
          behind: character("behind"),
        },
      },
      roll,
    );

    expect(
      listCharacterDamageCloseLineAreaOptions(character("actor", [power])),
    ).toMatchObject([{ includeSelf: true }]);
    expect(result.summary).toMatchObject({ includeSelf: true });
    expect(
      result.summary.targets.map((target) => [
        target.targetId,
        target.selected,
      ]),
    ).toEqual([
      ["actor", true],
      ["endpoint", true],
      ["outside-width", false],
      ["behind", false],
    ]);
    expect(result.summary.targets[0]).toMatchObject({
      targetId: "actor",
      selected: true,
      dodge: { outcome: "failed" },
      resistance: { outcome: "failed" },
    });
    expect(roll).toHaveBeenCalledTimes(4);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });
});
