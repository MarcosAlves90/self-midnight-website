import { describe, expect, it } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Effect, ModifierInstance, Power } from "@/modules/powers";
import {
  executeCharacterCureDiseasePoison,
  listCharacterCureDiseasePoisonOptions,
} from "./execute-character-cure-disease-poison";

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
    id: "cure-disease-poison",
    name: "Cura Preventiva",
    rank: 5,
    descriptors: ["biológico"],
    modifiers: [],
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
    skills: [
      {
        id: "TRATAMENTO",
        name: "Tratamento",
        attribute: "INT",
        value: 5,
        others: 2,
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
  return applySessionEvent(state, {
    type: "apply-condition",
    condition: {
      id: "target-impaired",
      participantId: "target",
      conditionId: "impaired",
      label: "Impaired",
      duration: { kind: "until-recovery" },
      components: ["check"],
    },
  }).state;
}

function request(
  overrides: Partial<
    Parameters<typeof executeCharacterCureDiseasePoison>[2]
  > = {},
) {
  return {
    actorId: "actor",
    targetId: "target",
    powerId: "cure-disease-poison",
    effectId: "cura",
    actorCharacter: character("actor", [curePower()]),
    targetCharacter: character("target", []),
    ...overrides,
  };
}

describe("character Cure disease-and-poison encounter integration", () => {
  it("lists only unitary close Cure powers and linked character targets", () => {
    const options = listCharacterCureDiseasePoisonOptions(
      character("actor", [
        curePower(),
        curePower({
          id: "area-cure",
          modifiers: [modifierInstance("area")],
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

    expect(options.diseasePoisonCures).toEqual([
      expect.objectContaining({
        powerId: "cure-disease-poison",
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

  it("creates one rank protection without a d20 and spends one standard action", () => {
    const result = executeCharacterCureDiseasePoison(
      startedEncounter(),
      session(),
      request(),
    );

    expect(result.summary).toMatchObject({
      mode: "disease-poison",
      actorId: "actor",
      targetId: "target",
      outcome: "success",
      bonus: 5,
      target: {
        conditions: ["impaired"],
        temporaryModifiers: [
          expect.objectContaining({
            value: 5,
            source: "cure:disease-poison",
            consumption: "next-applicable-check",
          }),
        ],
      },
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.encounter.cureUseTurnByParticipant?.actor).toBeDefined();
  });

  it("allows self-protection while leaving existing conditions unchanged", () => {
    const result = executeCharacterCureDiseasePoison(
      startedEncounter(),
      session(),
      request({
        targetId: "actor",
        targetCharacter: character("actor", []),
      }),
    );

    expect(result.summary).toMatchObject({
      mode: "disease-poison",
      targetId: "actor",
      bonus: 5,
      target: {
        conditions: [],
        temporaryModifiers: [
          expect.objectContaining({
            value: 5,
            source: "cure:disease-poison",
          }),
        ],
      },
    });
  });

  it("rejects Area and non-close profiles before creating protection", () => {
    expect(() =>
      executeCharacterCureDiseasePoison(
        startedEncounter(),
        session(),
        request({
          actorCharacter: character("actor", [
            curePower({ modifiers: [modifierInstance("area")] }),
          ]),
        }),
      ),
    ).toThrow(/area|modifier/i);

    expect(() =>
      executeCharacterCureDiseasePoison(
        startedEncounter(),
        session(),
        request({
          actorCharacter: character("actor", [
            curePower({
              effects: [cureEffect({ range: "distancia" })],
            }),
          ]),
        }),
      ),
    ).toThrow(/close|range/i);
  });

  it("rejects forged target linkage before session persistence", () => {
    expect(() =>
      executeCharacterCureDiseasePoison(
        startedEncounter(),
        session(),
        request({ targetCharacter: character("other-user", []) }),
      ),
    ).toThrow(/target character is not authorized/i);
  });
});
