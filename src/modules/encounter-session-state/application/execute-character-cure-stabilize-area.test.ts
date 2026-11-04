import { describe, expect, it } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Effect, ModifierInstance, Power } from "@/modules/powers";
import {
  executeCharacterCureStabilizeArea,
  listCharacterCureStabilizeAreaOptions,
} from "./execute-character-cure-stabilize-area";

const cureEffect: Effect = {
  id: "cura",
  name: "Cura",
  baseCost: 2,
  description: "Remove condições de Dano.",
  category: "geral",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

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

function curePower(
  id: string,
  modifiers: ModifierInstance[] = [
    modifierInstance("area"),
    modifierInstance("estabilizar"),
  ],
  effect: Effect = cureEffect,
): Power {
  return {
    id,
    name: id,
    rank: 5,
    descriptors: ["biológico"],
    modifiers,
    effects: [effect],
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
    attributes: [],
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

function applyMoribund(
  state: ReturnType<typeof session>,
  participantId: "target" | "ally",
) {
  return applySessionEvent(state, {
    type: "apply-condition",
    condition: {
      id: `${participantId}-moribund`,
      participantId,
      conditionId: "moribundo",
      label: "Moribundo",
      components: ["condition"],
      duration: { kind: "until-recovery" },
    },
  }).state;
}

function sessionWithMoribund() {
  let state = applyMoribund(session(), "target");
  state = applySessionEvent(state, {
    type: "apply-condition",
    condition: {
      id: "target-dazed",
      participantId: "target",
      conditionId: "tonto",
      label: "Tonto",
      components: ["condition"],
      duration: { kind: "turns", remaining: 1 },
    },
  }).state;
  return applyMoribund(state, "ally");
}

function request(
  overrides: Partial<
    Parameters<typeof executeCharacterCureStabilizeArea>[2]
  > = {},
) {
  return {
    actorId: "actor",
    targetIds: ["target", "ally"],
    powerId: "stabilize-area",
    effectId: "cura",
    actorCharacter: character("actor", [curePower("stabilize-area")]),
    targetCharacters: {
      target: character("target", []),
      ally: character("ally", []),
    },
    ...overrides,
  };
}

describe("character Cure Stabilize Area encounter integration", () => {
  it("lists only Area Cure powers with Estabilizar and Moribundo targets", () => {
    const options = listCharacterCureStabilizeAreaOptions(
      character("actor", [
        curePower("stabilize-area"),
        curePower("unitary", [modifierInstance("estabilizar")]),
        curePower("energizing", [
          modifierInstance("area"),
          modifierInstance("estabilizar"),
          modifierInstance("energizante"),
        ]),
        curePower(
          "ranged",
          [modifierInstance("area"), modifierInstance("estabilizar")],
          {
            ...cureEffect,
            range: "distancia",
          },
        ),
      ]),
      [
        { participantId: "target", label: "target" },
        { participantId: "ally", label: "ally" },
      ],
    );

    expect(options.stabilizeAreaCures).toEqual([
      expect.objectContaining({
        powerId: "stabilize-area",
        effectId: "cura",
        rank: 5,
        range: "close",
      }),
    ]);
    expect(options.stabilizeAreaTargets).toEqual([
      { participantId: "target", label: "target" },
      { participantId: "ally", label: "ally" },
    ]);
  });

  it("stabilizes every selected Moribundo target without a roll and consumes one standard action", () => {
    const result = executeCharacterCureStabilizeArea(
      startedEncounter(),
      sessionWithMoribund(),
      request(),
    );

    expect(result.summary).toEqual({
      mode: "stabilize-area",
      actorId: "actor",
      targetIds: ["target", "ally"],
      powerId: "stabilize-area",
      effectId: "cura",
      status: "stabilized",
      automatic: true,
      stabilized: 2,
      stabilizedByTarget: { target: true, ally: true },
      targets: {
        target: { conditions: ["tonto"] },
        ally: { conditions: [] },
      },
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.engine.events).toEqual([
      {
        type: "remove-condition",
        participantId: "target",
        conditionInstanceId: "target-moribund",
      },
      {
        type: "remove-condition",
        participantId: "ally",
        conditionInstanceId: "ally-moribund",
      },
    ]);
    expect(result.engine.automatic).toBe(true);
  });

  it("rejects empty, duplicate, and partially non-Moribundo target sets before consuming the action", () => {
    expect(() =>
      executeCharacterCureStabilizeArea(
        startedEncounter(),
        sessionWithMoribund(),
        request({ targetIds: [] }),
      ),
    ).toThrow(/target ids.*empty/i);

    expect(() =>
      executeCharacterCureStabilizeArea(
        startedEncounter(),
        sessionWithMoribund(),
        request({ targetIds: ["target", "target"] }),
      ),
    ).toThrow(/target ids.*unique/i);

    const encounter = startedEncounter();
    const before = sessionWithMoribund();
    const sessionWithOneMoribund = applySessionEvent(session(), {
      type: "apply-condition",
      condition: {
        id: "target-moribund",
        participantId: "target",
        conditionId: "moribundo",
        label: "Moribundo",
        components: ["condition"],
        duration: { kind: "until-recovery" },
      },
    }).state;

    expect(() =>
      executeCharacterCureStabilizeArea(
        encounter,
        sessionWithOneMoribund,
        request(),
      ),
    ).toThrow(/moribundo/i);
    expect(encounter.actionsByParticipant.actor.standard).toBe(1);
    expect(sessionWithOneMoribund).toEqual(
      expect.objectContaining({
        participants: expect.objectContaining({
          target: expect.objectContaining({
            conditions: [expect.objectContaining({ id: "target-moribund" })],
          }),
        }),
      }),
    );
    expect(before.participants.target?.conditions).toHaveLength(2);
  });

  it("rejects unsupported modifiers and forged target linkage without changing state", () => {
    const encounter = startedEncounter();
    const sessionState = sessionWithMoribund();
    const before = structuredClone({ encounter, session: sessionState });

    expect(() =>
      executeCharacterCureStabilizeArea(
        encounter,
        sessionState,
        request({
          actorCharacter: character("actor", [
            curePower("stabilize-area", [
              modifierInstance("area"),
              modifierInstance("estabilizar"),
              modifierInstance("energizante"),
            ]),
          ]),
        }),
      ),
    ).toThrow(/modifier/i);

    expect(() =>
      executeCharacterCureStabilizeArea(
        encounter,
        sessionState,
        request({
          targetCharacters: {
            target: character("other-user", []),
            ally: character("ally", []),
          },
        }),
      ),
    ).toThrow(/target character is not authorized/i);

    expect({ encounter, session: sessionState }).toEqual(before);
  });
});
