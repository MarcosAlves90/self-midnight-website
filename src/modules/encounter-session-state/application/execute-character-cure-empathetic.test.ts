import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Effect, ModifierInstance, Power } from "@/modules/powers";
import {
  executeCharacterCureEmpathetic,
  listCharacterCureEmpatheticOptions,
} from "./execute-character-cure-empathetic";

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

function modifierInstance(
  modifierId: string,
  type: "extra" | "falha" = "extra",
): ModifierInstance {
  return {
    id: `${modifierId}-1`,
    modifierId,
    modifier: {
      id: modifierId,
      name: modifierId,
      type,
      costPerRank: type === "falha" ? -1 : 1,
      description: "",
      appliesTo: ["cura"],
    },
    appliesTo: ["cura"],
  };
}

function curePower(overrides: Partial<Power> = {}): Power {
  return {
    id: "cure-empathetic",
    name: "Cura Empática",
    rank: 5,
    descriptors: ["biológico"],
    modifiers: [modifierInstance("empatico", "falha")],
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

function session({
  actorConditions = ["tonto"],
  targetConditions = ["abatido", "tonto"],
} = {}) {
  let state = createSessionState();
  for (const id of ["actor", "target"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  for (const [participantId, conditions] of [
    ["actor", actorConditions],
    ["target", targetConditions],
  ] as const) {
    for (const conditionId of conditions) {
      state = applySessionEvent(state, {
        type: "apply-condition",
        condition: {
          id: `${participantId}-${conditionId}`,
          participantId,
          conditionId,
          label: conditionId,
          duration: { kind: "until-recovery" },
          components: ["condition"],
        },
      }).state;
    }
  }
  return state;
}

function request(
  overrides: Partial<Parameters<typeof executeCharacterCureEmpathetic>[2]> = {},
) {
  return {
    actorId: "actor",
    targetId: "target",
    powerId: "cure-empathetic",
    effectId: "cura",
    actorCharacter: character("actor", [curePower()]),
    targetCharacter: character("target", []),
    ...overrides,
  };
}

describe("character Empathic Cure encounter integration", () => {
  it("lists only Empathic close Cure powers and allows self or another character", () => {
    const options = listCharacterCureEmpatheticOptions(
      character("actor", [
        curePower(),
        curePower({
          id: "ordinary-cure",
          name: "Cura ordinária",
          modifiers: [],
        }),
        curePower({
          id: "area-cure",
          modifiers: [
            modifierInstance("empatico", "falha"),
            modifierInstance("area"),
          ],
        }),
        curePower({
          id: "ranged-cure",
          effects: [cureEffect({ range: "distancia" })],
        }),
      ]),
      [
        { participantId: "actor", label: "actor" },
        { participantId: "target", label: "target" },
      ],
    );

    expect(options.empatheticCures).toEqual([
      expect.objectContaining({
        powerId: "cure-empathetic",
        effectId: "cura",
        rank: 5,
        range: "close",
      }),
    ]);
    expect(options.targets).toEqual([
      { participantId: "actor", label: "actor" },
      { participantId: "target", label: "target" },
    ]);
    expect(
      listCharacterCureEmpatheticOptions(
        character("actor", [curePower()], { treatment: 0 }),
        [{ participantId: "target", label: "target" }],
      ).empatheticCures,
    ).toEqual([]);
  });

  it("removes target conditions and reapplies them to another character", () => {
    const roller = vi.fn().mockReturnValue(20);
    const result = executeCharacterCureEmpathetic(
      startedEncounter(),
      session(),
      request(),
      roller,
    );

    expect(result.summary).toMatchObject({
      mode: "empathetic",
      actorId: "actor",
      targetId: "target",
      outcome: "success",
      checkTotal: 35,
      difficultyClass: 10,
      degree: 7,
      healed: 2,
      actor: { conditions: ["tonto", "abatido", "tonto"] },
      target: { conditions: [] },
    });
    expect(
      result.session.participants.actor?.conditions
        .filter((condition) => condition.source === "cure:empatico")
        .map((condition) => condition.conditionId),
    ).toEqual(["abatido", "tonto"]);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.encounter.cureUseTurnByParticipant?.actor).toBeDefined();
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("consumes the action but leaves both participants unchanged on failure", () => {
    const beforeSession = session();
    const roller = vi.fn().mockReturnValue(1);
    const result = executeCharacterCureEmpathetic(
      startedEncounter(),
      beforeSession,
      request({
        actorCharacter: character("actor", [curePower()], {
          treatment: 1,
          intelligence: 0,
        }),
      }),
      roller,
    );

    expect(result.summary).toMatchObject({
      outcome: "failure",
      healed: 0,
      actor: { conditions: ["tonto"] },
      target: { conditions: ["abatido", "tonto"] },
    });
    expect(result.session.participants.actor?.conditions).toEqual(
      beforeSession.participants.actor?.conditions,
    );
    expect(result.session.participants.target?.conditions).toEqual(
      beforeSession.participants.target?.conditions,
    );
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("does not create Empathic backlash when the actor is the target", () => {
    const roller = vi.fn().mockReturnValue(20);
    const result = executeCharacterCureEmpathetic(
      startedEncounter(),
      session({ actorConditions: ["abatido", "tonto"], targetConditions: [] }),
      request({
        targetId: "actor",
        targetCharacter: character("actor", []),
      }),
      roller,
    );

    expect(result.summary).toMatchObject({
      targetId: "actor",
      outcome: "success",
      healed: 2,
      actor: { conditions: [] },
      target: { conditions: [] },
    });
    expect(
      result.session.participants.actor?.conditions.some(
        (condition) => condition.source === "cure:empatico",
      ),
    ).toBe(false);
  });

  it("rejects a Cure carrying Empathic plus another applied modifier", () => {
    expect(() =>
      executeCharacterCureEmpathetic(
        startedEncounter(),
        session(),
        request({
          actorCharacter: character("actor", [
            curePower({
              modifiers: [
                modifierInstance("empatico", "falha"),
                modifierInstance("area"),
              ],
            }),
          ]),
        }),
        vi.fn().mockReturnValue(20),
      ),
    ).toThrow(/modifier/i);
  });

  it("requires the encounter participants to be linked to the supplied sheets", () => {
    expect(() =>
      executeCharacterCureEmpathetic(
        startedEncounter(),
        session(),
        request({ targetCharacter: character("other", []) }),
        vi.fn().mockReturnValue(20),
      ),
    ).toThrow(/target character is not authorized/i);
  });
});
