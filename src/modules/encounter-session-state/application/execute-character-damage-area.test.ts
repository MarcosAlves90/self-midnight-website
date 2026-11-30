import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import {
  executeCharacterDamageArea,
  listCharacterDamageAreaOptions,
} from "./execute-character-damage-area";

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

function damageAreaPower(
  overrides: Partial<Power> = {},
  selective = false,
  includeSelf = false,
): Power {
  return {
    id: "burst-damage",
    name: "Explosão",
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

function encounterWithPositions(
  positions: Record<string, { x: number; y: number } | undefined> = {
    actor: { x: 0, y: 0 },
    near: { x: 3, y: 4 },
    boundary: { x: 30, y: 0 },
    far: { x: 31, y: 0 },
  },
) {
  let state = createEncounterState("encounter");
  for (const [id, initiative] of [
    ["actor", 30],
    ["near", 20],
    ["boundary", 10],
    ["far", 5],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id,
        label: id,
        initiative,
        characterId: `char-${id}`,
        ...(positions[id] === undefined ? {} : { position: positions[id] }),
      },
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function session() {
  let state = createSessionState();
  for (const id of ["actor", "near", "boundary", "far"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return state;
}

describe("character Damage Area encounter integration", () => {
  it("adds the declared origin-relative cover only to Dodge and skips targets with no line of effect", () => {
    const power = damageAreaPower();
    let encounter = applyEncounterEvent(encounterWithPositions(), {
      type: "set-direct-attack-visibility", attackerId: "actor", targetId: "near",
      expectedVersion: 1, cover: "heavy", concealment: "unknown-location",
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "add-line-of-effect-blocker",
      blocker: { id: "private-wall", start: { x: 15, y: -1 }, end: { x: 15, y: 1 } },
    }).state;
    const roller = vi.fn().mockReturnValue(11);
    const result = executeCharacterDamageArea(encounter, session(), {
      actorId: "actor", powerId: power.id, effectId: "dano",
      actorCharacter: character("actor", [power]),
      targetCharacters: { near: character("near"), boundary: character("boundary"), far: character("far") },
    }, roller);
    expect(result.engine.targets[0].dodge?.modifiers).toContainEqual({ label: "Cobertura da área", value: 5 });
    expect(result.engine.targets[0].resistance?.request.modifiers).not.toContainEqual(expect.objectContaining({ label: "Cobertura da área" }));
    expect(result.summary.targets.map(({ targetId, selected, spatialAssessment }) => [targetId, selected, spatialAssessment])).toEqual([
      ["near", true, "verified"], ["boundary", false, "unavailable"], ["far", false, "outside-range"],
    ]);
    expect(roller).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(result.summary)).not.toContain("private-wall");
  });

  it("derives the inclusive 30-foot Burst roster, excludes the actor and resolves each selected target", () => {
    const power = damageAreaPower();
    const result = executeCharacterDamageArea(
      encounterWithPositions(),
      session(),
      {
        actorId: "actor",
        powerId: power.id,
        effectId: "dano",
        actorCharacter: character("actor", [power]),
        targetCharacters: {
          near: character("near"),
          boundary: character("boundary"),
          far: character("far"),
        },
      },
      vi.fn().mockReturnValue(1),
    );

    expect(listCharacterDamageAreaOptions(character("actor", [power]))).toEqual(
      [
        {
          powerId: "burst-damage",
          effectId: "dano",
          label: "Explosão",
          rank: 5,
          range: "close",
          areaShape: "burst",
          radiusFeet: 30,
          includeSelf: false,
        },
      ],
    );
    expect(result.summary).toMatchObject({
      mode: "area-burst",
      actorId: "actor",
      origin: { x: 0, y: 0 },
      radiusFeet: 30,
      includeSelf: false,
    });
    expect(
      result.summary.targets.map((target) => [
        target.targetId,
        target.selected,
      ]),
    ).toEqual([
      ["near", true],
      ["boundary", true],
      ["far", false],
    ]);
    expect(
      result.summary.targets.filter((target) => target.selected),
    ).toHaveLength(2);
    expect(
      result.summary.targets.some((target) => target.targetId === "actor"),
    ).toBe(false);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("rejects a missing server position before consuming the action or rolling", () => {
    const roll = vi.fn().mockReturnValue(1);
    expect(() =>
      executeCharacterDamageArea(
        encounterWithPositions({
          actor: undefined,
          near: { x: 3, y: 4 },
          boundary: { x: 30, y: 0 },
          far: { x: 31, y: 0 },
        }),
        session(),
        {
          actorId: "actor",
          powerId: "burst-damage",
          effectId: "dano",
          actorCharacter: character("actor", [damageAreaPower()]),
          targetCharacters: {
            near: character("near"),
            boundary: character("boundary"),
            far: character("far"),
          },
        },
        roll,
      ),
    ).toThrow(/origin|position/i);
    expect(roll).not.toHaveBeenCalled();
  });

  it("does not expose Selective in the unsupported Close Burst profile", () => {
    expect(
      listCharacterDamageAreaOptions(
        character("actor", [damageAreaPower({}, true)]),
      ),
    ).toEqual([]);
  });

  it("includes the actor only with Include Self and resolves it from actorCharacter", () => {
    const power = damageAreaPower({}, false, true);
    const actorCharacter = character("actor", [power]);
    const roll = vi.fn().mockReturnValue(1);
    const result = executeCharacterDamageArea(
      encounterWithPositions(),
      session(),
      {
        actorId: "actor",
        powerId: power.id,
        effectId: "dano",
        actorCharacter,
        targetCharacters: {
          near: character("near"),
          boundary: character("boundary"),
          far: character("far"),
        },
      },
      roll,
    );

    expect(
      listCharacterDamageAreaOptions(character("actor", [power])),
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
      ["boundary", true],
      ["far", false],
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
