import { describe, expect, it } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Effect, ModifierInstance, Power } from "@/modules/powers";
import {
  executeCharacterCureDiseasePoisonArea,
  listCharacterCureDiseasePoisonAreaOptions,
} from "./execute-character-cure-disease-poison-area";

const attributes = [
  ["FOR", 1],
  ["VIG", 2],
  ["AGI", 3],
  ["DES", 4],
  ["LUT", 5],
  ["INT", 3],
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

const cureEffect = (overrides: Partial<Effect> = {}): Effect => ({
  id: "cura",
  name: "Cura",
  baseCost: 2,
  description: "Concede proteção contra doença e veneno.",
  category: "geral",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
  ...overrides,
});

function modifierInstance(modifierId: string): ModifierInstance {
  return {
    id: `${modifierId}-1`,
    modifierId,
    modifier: {
      id: modifierId,
      name: modifierId,
      type: "extra",
      costPerRank: 1,
      description: "",
      appliesTo: ["cura"],
    },
    appliesTo: ["cura"],
  };
}

function curePower(overrides: Partial<Power> = {}): Power {
  return {
    id: "cure-area",
    name: "Cura em Área",
    rank: 5,
    descriptors: ["biológico"],
    modifiers: [modifierInstance("area")],
    effects: [cureEffect()],
    ...overrides,
  };
}

function character(id: string, powers: Power[]): CharacterDocument {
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
    },
    customDescriptors: [],
  };
}

function startedEncounter() {
  let state = createEncounterState("encounter");
  for (const [id, initiative] of [
    ["actor", 30],
    ["target", 20],
    ["ally", 10],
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
  for (const id of ["actor", "target", "ally"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return state;
}

function request(
  overrides: Partial<
    Parameters<typeof executeCharacterCureDiseasePoisonArea>[2]
  > = {},
) {
  return {
    actorId: "actor",
    targetIds: ["target", "ally"],
    powerId: "cure-area",
    effectId: "cura",
    actorCharacter: character("actor", [curePower()]),
    targetCharacters: {
      target: character("target", []),
      ally: character("ally", []),
    },
    ...overrides,
  };
}

describe("character Cure disease-and-poison Area encounter integration", () => {
  it("lists only Area close Cure powers and linked character targets", () => {
    const options = listCharacterCureDiseasePoisonAreaOptions(
      character("actor", [
        curePower(),
        curePower({
          id: "unitary-cure",
          name: "Cura unitária",
          modifiers: [],
        }),
        curePower({
          id: "distance-cure",
          effects: [cureEffect({ range: "distancia" })],
        }),
        curePower({
          id: "unsupported-cure",
          modifiers: [
            modifierInstance("area"),
            modifierInstance("energizante"),
          ],
        }),
      ]),
      [
        { participantId: "actor", label: "actor" },
        { participantId: "target", label: "target" },
      ],
    );

    expect(options.diseasePoisonAreaCures).toEqual([
      expect.objectContaining({
        powerId: "cure-area",
        effectId: "cura",
        rank: 5,
        range: "close",
      }),
    ]);
    expect(options.targets).toEqual([
      { participantId: "actor", label: "actor" },
      { participantId: "target", label: "target" },
    ]);
  });

  it("grants one rank protection to every selected target with one standard action", () => {
    const result = executeCharacterCureDiseasePoisonArea(
      startedEncounter(),
      session(),
      request(),
    );

    expect(result.summary).toMatchObject({
      mode: "disease-poison-area",
      actorId: "actor",
      targetIds: ["target", "ally"],
      outcome: "success",
      bonus: 5,
      bonusByTarget: { target: 5, ally: 5 },
    });
    for (const targetId of ["target", "ally"]) {
      expect(result.summary.targets[targetId]).toMatchObject({
        conditions: [],
        temporaryModifiers: [
          expect.objectContaining({
            value: 5,
            source: "cure:disease-poison",
            consumption: "next-applicable-check",
          }),
        ],
      });
    }
    expect(result.engine.events).toHaveLength(2);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("rejects empty and duplicate target sets before creating protection", () => {
    expect(() =>
      executeCharacterCureDiseasePoisonArea(
        startedEncounter(),
        session(),
        request({ targetIds: [] }),
      ),
    ).toThrow(/target ids.*empty/i);

    expect(() =>
      executeCharacterCureDiseasePoisonArea(
        startedEncounter(),
        session(),
        request({ targetIds: ["target", "target"] }),
      ),
    ).toThrow(/target ids.*unique/i);
  });

  it("rejects unsupported modifiers and forged target linkage", () => {
    expect(() =>
      executeCharacterCureDiseasePoisonArea(
        startedEncounter(),
        session(),
        request({
          actorCharacter: character("actor", [
            curePower({
              modifiers: [
                modifierInstance("area"),
                modifierInstance("energizante"),
              ],
            }),
          ]),
        }),
      ),
    ).toThrow(/modifier/i);

    expect(() =>
      executeCharacterCureDiseasePoisonArea(
        startedEncounter(),
        session(),
        request({
          targetCharacters: {
            target: character("other-user", []),
            ally: character("ally", []),
          },
        }),
      ),
    ).toThrow(/target character is not authorized/i);
  });
});
