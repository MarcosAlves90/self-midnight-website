import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Effect, ModifierInstance, Power } from "@/modules/powers";
import {
  executeCharacterCureArea,
  listCharacterCureAreaOptions,
} from "./execute-character-cure-area";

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
  description: "Remove condições de Dano.",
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

function character(
  id: string,
  powers: Power[],
  options: { treatment?: number; intelligence?: number } = {},
): CharacterDocument {
  const nextAttributes = structuredClone(attributes);
  const intelligence = nextAttributes.find(
    (attribute) => attribute.id === "INT",
  );
  if (intelligence && options.intelligence !== undefined) {
    intelligence.value = options.intelligence;
  }

  return {
    id: `char-${id}`,
    userId: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes: nextAttributes,
    skills: [
      {
        id: "TRATAMENTO",
        name: "Tratamento",
        attribute: "INT",
        value: options.treatment ?? 5,
        others: options.treatment === 1 ? 0 : 2,
        onlyTrained: true,
      },
    ],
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

function applyDamage(state: ReturnType<typeof session>) {
  let next = applySessionEvent(state, {
    type: "apply-condition",
    condition: {
      id: "target-incapacitated",
      participantId: "target",
      conditionId: "incapacitado",
      label: "Incapacitado",
      duration: { kind: "until-recovery" },
      components: ["condition"],
    },
  }).state;
  next = applySessionEvent(next, {
    type: "apply-condition",
    condition: {
      id: "target-staggered",
      participantId: "target",
      conditionId: "abatido",
      label: "Abatido",
      duration: { kind: "until-recovery" },
      components: ["condition"],
    },
  }).state;
  return applySessionEvent(next, {
    type: "apply-condition",
    condition: {
      id: "ally-dazed",
      participantId: "ally",
      conditionId: "tonto",
      label: "Tonto",
      duration: { kind: "until-recovery" },
      components: ["condition"],
    },
  }).state;
}

function request(
  overrides: Partial<Parameters<typeof executeCharacterCureArea>[2]> = {},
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

describe("character Cure Area encounter integration", () => {
  it("lists only ordinary Area Cure powers and linked character targets", () => {
    const options = listCharacterCureAreaOptions(
      character("actor", [
        curePower(),
        curePower({
          id: "unitary-cure",
          name: "Cura unitária",
          modifiers: [],
        }),
        curePower({
          id: "energizing-cure",
          name: "Cura energizante",
          modifiers: [
            modifierInstance("area"),
            modifierInstance("energizante"),
          ],
        }),
        curePower({
          id: "distance-cure",
          effects: [cureEffect({ range: "distancia" })],
        }),
      ]),
      [
        { participantId: "actor", label: "actor" },
        { participantId: "target", label: "target" },
      ],
    );

    expect(options.areaCures).toEqual([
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

  it("rolls once and applies the shared degree independently to every target", () => {
    const roll = vi.fn().mockReturnValue(20);
    const result = executeCharacterCureArea(
      startedEncounter(),
      applyDamage(session()),
      request(),
      roll,
    );

    expect(result.summary).toMatchObject({
      mode: "area",
      actorId: "actor",
      targetIds: ["target", "ally"],
      outcome: "success",
      checkTotal: 35,
      difficultyClass: 10,
      degree: 7,
      healed: 3,
      healedByTarget: { target: 2, ally: 1 },
    });
    expect(result.summary.targets.target.conditions).toEqual([]);
    expect(result.summary.targets.ally.conditions).toEqual([]);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(roll).toHaveBeenCalledTimes(1);
  });

  it("leaves every target unchanged after a failed shared check", () => {
    const before = applyDamage(session());
    const result = executeCharacterCureArea(
      startedEncounter(),
      before,
      request({
        actorCharacter: character("actor", [curePower({ rank: 1 })], {
          treatment: 1,
          intelligence: -10,
        }),
      }),
      () => 1,
    );

    expect(result.summary).toMatchObject({
      mode: "area",
      outcome: "failure",
      healed: 0,
      healedByTarget: { target: 0, ally: 0 },
    });
    expect(result.session).toEqual(before);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("rejects empty and duplicate target sets before rolling", () => {
    const roll = vi.fn().mockReturnValue(20);

    expect(() =>
      executeCharacterCureArea(
        startedEncounter(),
        applyDamage(session()),
        request({ targetIds: [] }),
        roll,
      ),
    ).toThrow(/target ids.*empty/i);

    expect(() =>
      executeCharacterCureArea(
        startedEncounter(),
        applyDamage(session()),
        request({ targetIds: ["target", "target"] }),
        roll,
      ),
    ).toThrow(/target ids.*unique/i);
    expect(roll).not.toHaveBeenCalled();
  });

  it("rejects unsupported modifiers and forged target linkage", () => {
    expect(() =>
      executeCharacterCureArea(
        startedEncounter(),
        applyDamage(session()),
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
      executeCharacterCureArea(
        startedEncounter(),
        applyDamage(session()),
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
