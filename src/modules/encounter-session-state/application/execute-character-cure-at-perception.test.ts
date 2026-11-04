import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Effect, ModifierInstance, Power } from "@/modules/powers";
import {
  executeCharacterCureAtPerception,
  listCharacterCureAtPerceptionOptions,
} from "./execute-character-cure-at-perception";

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
  range: "distancia",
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
    id: "cure-perception",
    name: "Cura Perceptiva",
    rank: 5,
    descriptors: ["biológico"],
    modifiers: [modifierInstance("percepcao-extra")],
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
      id: "target-staggered",
      participantId: "target",
      conditionId: "abatido",
      label: "Abatido",
      duration: { kind: "until-recovery" },
      components: ["condition"],
    },
  }).state;
}

function request(
  overrides: Partial<
    Parameters<typeof executeCharacterCureAtPerception>[2]
  > = {},
) {
  return {
    actorId: "actor",
    targetId: "target",
    powerId: "cure-perception",
    effectId: "cura",
    actorCharacter: character("actor", [curePower()]),
    targetCharacter: character("target", []),
    ...overrides,
  };
}

describe("character Cure at Perception encounter integration", () => {
  it("lists only Perception distance Cure powers and non-self character targets", () => {
    const options = listCharacterCureAtPerceptionOptions(
      character("actor", [
        curePower(),
        curePower({
          id: "ordinary-cure",
          modifiers: [],
        }),
        curePower({
          id: "close-cure",
          effects: [cureEffect({ range: "perto" })],
        }),
        curePower({
          id: "area-cure",
          modifiers: [
            modifierInstance("percepcao-extra"),
            modifierInstance("area"),
          ],
        }),
      ]),
      [{ participantId: "target", label: "target" }],
    );

    expect(options.perceptionCures).toEqual([
      expect.objectContaining({
        powerId: "cure-perception",
        effectId: "cura",
        rank: 5,
        range: "ranged",
      }),
    ]);
    expect(options.targets).toEqual([
      { participantId: "target", label: "target" },
    ]);
    expect(
      listCharacterCureAtPerceptionOptions(
        character("actor", [curePower()], { treatment: 0 }),
        [{ participantId: "target", label: "target" }],
      ).perceptionCures,
    ).toEqual([]);
  });

  it("resolves a perceived target with one Cure roll and one standard action", () => {
    const roller = vi.fn().mockReturnValue(20);
    const result = executeCharacterCureAtPerception(
      startedEncounter(),
      session(),
      request(),
      roller,
    );

    expect(result.summary).toMatchObject({
      mode: "at-perception",
      actorId: "actor",
      targetId: "target",
      outcome: "success",
      healed: 1,
      difficultyClass: 10,
      target: { conditions: [] },
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.encounter.cureUseTurnByParticipant?.actor).toBeDefined();
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("consumes the action but leaves the target unchanged on a failed Cure", () => {
    const roller = vi.fn().mockReturnValue(1);
    const result = executeCharacterCureAtPerception(
      startedEncounter(),
      session(),
      request({
        actorCharacter: character("actor", [curePower()], {
          treatment: 1,
          intelligence: -20,
        }),
      }),
      roller,
    );

    expect(result.summary).toMatchObject({
      mode: "at-perception",
      outcome: "failure",
      healed: 0,
      target: { conditions: ["abatido"] },
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("rejects self targets and unsupported profiles before rolling", () => {
    const roller = vi.fn().mockReturnValue(20);

    expect(() =>
      executeCharacterCureAtPerception(
        startedEncounter(),
        session(),
        request({
          targetId: "actor",
          targetCharacter: character("actor", []),
        }),
        roller,
      ),
    ).toThrow(/another participant/i);

    expect(() =>
      executeCharacterCureAtPerception(
        startedEncounter(),
        session(),
        request({
          actorCharacter: character("actor", [
            curePower({
              modifiers: [
                modifierInstance("percepcao-extra"),
                modifierInstance("area"),
              ],
            }),
          ]),
        }),
        roller,
      ),
    ).toThrow(/perception.*modifier/i);

    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects forged target linkage and non-distance profiles", () => {
    expect(() =>
      executeCharacterCureAtPerception(
        startedEncounter(),
        session(),
        request({ targetCharacter: character("other-user", []) }),
      ),
    ).toThrow(/target character is not authorized/i);

    expect(() =>
      executeCharacterCureAtPerception(
        startedEncounter(),
        session(),
        request({
          actorCharacter: character("actor", [
            curePower({ effects: [cureEffect({ range: "perto" })] }),
          ]),
        }),
      ),
    ).toThrow(/distance range/i);
  });
});
