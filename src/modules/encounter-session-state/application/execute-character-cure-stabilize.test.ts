import { describe, expect, it } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Effect, ModifierInstance, Power } from "@/modules/powers";
import {
  executeCharacterCureStabilize,
  listCharacterCureStabilizeOptions,
} from "./execute-character-cure-stabilize";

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
  modifiers: ModifierInstance[] = [modifierInstance("estabilizar")],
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
    ["actor", 20],
    ["target", 10],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id,
        label: id,
        initiative,
        characterId: `char-${id}`,
      },
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function sessionWithMoribund() {
  let state = createSessionState();
  for (const id of ["actor", "target"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  state = applySessionEvent(state, {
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
  return applySessionEvent(state, {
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
}

function request(
  overrides: Partial<Parameters<typeof executeCharacterCureStabilize>[2]> = {},
) {
  return {
    actorId: "actor",
    targetId: "target",
    powerId: "stabilize",
    effectId: "cura",
    actorCharacter: character("actor", [curePower("stabilize")]),
    ...overrides,
  };
}

describe("character Cure Stabilize encounter integration", () => {
  it("lists only Cure powers with Estabilizar alone and does not require Treatment", () => {
    const options = listCharacterCureStabilizeOptions(
      character("actor", [
        curePower("stabilize"),
        curePower("ordinary", []),
        curePower("energizing", [
          modifierInstance("estabilizar"),
          modifierInstance("energizante"),
        ]),
        curePower("ranged", [], {
          ...cureEffect,
          range: "distancia",
        }),
      ]),
      [{ participantId: "target", label: "target" }],
    );

    expect(options.stabilizations).toEqual([
      expect.objectContaining({
        powerId: "stabilize",
        effectId: "cura",
        range: "close",
      }),
    ]);
    expect(options.targets).toEqual([
      { participantId: "target", label: "target" },
    ]);
  });

  it("stabilizes Moribundo automatically, consumes one standard action, and preserves other conditions", () => {
    const result = executeCharacterCureStabilize(
      startedEncounter(),
      sessionWithMoribund(),
      request(),
    );

    expect(result.summary).toEqual({
      mode: "stabilize",
      actorId: "actor",
      targetId: "target",
      powerId: "stabilize",
      effectId: "cura",
      status: "stabilized",
      automatic: true,
      target: { conditions: ["tonto"] },
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.engine.events).toEqual([
      {
        type: "remove-condition",
        participantId: "target",
        conditionInstanceId: "target-moribund",
      },
    ]);
    expect("checkTotal" in result.summary).toBe(false);
  });

  it("rejects a target without Moribundo before consuming the action", () => {
    const encounter = startedEncounter();
    const session = createSessionState();
    const registered = ["actor", "target"].reduce(
      (current, participantId) =>
        applySessionEvent(current, {
          type: "register-participant",
          participantId,
          kind: "character",
        }).state,
      session,
    );
    const before = structuredClone(registered);

    expect(() =>
      executeCharacterCureStabilize(encounter, registered, request()),
    ).toThrow(/moribundo/i);
    expect(encounter.actionsByParticipant.actor.standard).toBe(1);
    expect(registered).toEqual(before);
  });

  it("rejects an unsupported modifier and unlinked target without changing state", () => {
    const encounter = startedEncounter();
    const session = sessionWithMoribund();
    const before = structuredClone({ encounter, session });

    expect(() =>
      executeCharacterCureStabilize(
        encounter,
        session,
        request({
          actorCharacter: character("actor", [
            curePower("stabilize", [
              modifierInstance("estabilizar"),
              modifierInstance("energizante"),
            ]),
          ]),
        }),
      ),
    ).toThrow(/modifier/i);

    expect(() =>
      executeCharacterCureStabilize(
        encounter,
        session,
        request({ targetId: "missing" }),
      ),
    ).toThrow(/participant|target/i);

    expect({ encounter, session }).toEqual(before);
  });
});
