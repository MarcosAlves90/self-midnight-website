import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Effect, ModifierInstance, Power } from "@/modules/powers";
import {
  executeCharacterCure,
  listCharacterCureOptions,
} from "./execute-character-cure";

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
    id: "cure",
    name: "Cura Revigorante",
    rank: 5,
    descriptors: ["biológico"],
    modifiers: [],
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
  return applySessionEvent(next, {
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
  overrides: Partial<Parameters<typeof executeCharacterCure>[2]> = {},
) {
  return {
    actorId: "actor",
    targetId: "target",
    powerId: "cure",
    effectId: "cura",
    actorCharacter: character("actor", [curePower()]),
    ...overrides,
  };
}

describe("character Cure encounter integration", () => {
  it("lists only ordinary Cure powers and keeps actor and linked targets selectable", () => {
    const options = listCharacterCureOptions(
      character("actor", [
        curePower(),
        curePower({
          id: "energizing-cure",
          name: "Cura energizante",
          modifiers: [modifierInstance("energizante")],
        }),
      ]),
      [
        { participantId: "actor", label: "actor" },
        { participantId: "target", label: "target" },
      ],
    );

    expect(options.cures).toEqual([
      expect.objectContaining({
        powerId: "cure",
        effectId: "cura",
        rank: 5,
        range: "close",
      }),
    ]);
    expect(options.targets).toEqual([
      { participantId: "actor", label: "actor" },
      { participantId: "target", label: "target" },
    ]);
    expect(options.diseasePoisonAreaCures).toEqual([]);
    expect(options.diseasePoisonAreaTargets).toEqual([]);
    expect(options.areaCures).toEqual([]);
    expect(options.areaTargets).toEqual([]);
    expect(options.stabilizeAreaCures).toEqual([]);
    expect(options.stabilizeAreaTargets).toEqual([]);
    expect(options.afflictionRecoveryCures).toEqual([]);
  });

  it("rolls d20 plus the power rank, not Tratamento or INT", () => {
    const roll = vi.fn().mockReturnValue(20);
    const result = executeCharacterCure(
      startedEncounter(),
      applyDamage(session()),
      request(),
      roll,
    );

    expect(result.summary).toMatchObject({
      actorId: "actor",
      targetId: "target",
      powerId: "cure",
      effectId: "cura",
      outcome: "success",
      checkTotal: 25,
      difficultyClass: 10,
      degree: 5,
      healed: 2,
      target: { conditions: [] },
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.encounter.cureUseTurnByParticipant?.actor).toBeDefined();
    expect(roll).toHaveBeenCalledTimes(1);
  });

  it("allows self-targeting while preserving the canonical Cure result", () => {
    const result = executeCharacterCure(
      startedEncounter(),
      applySessionEvent(session(), {
        type: "apply-condition",
        condition: {
          id: "actor-staggered",
          participantId: "actor",
          conditionId: "abatido",
          label: "Abatido",
          duration: { kind: "until-recovery" },
          components: ["condition"],
        },
      }).state,
      request({ targetId: "actor" }),
      () => 10,
    );

    expect(result.summary.healed).toBe(1);
    expect(result.summary.targetId).toBe("actor");
  });

  it("reports a failed check and still consumes the standard action", () => {
    const before = applyDamage(session());
    const result = executeCharacterCure(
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
      outcome: "failure",
      checkTotal: 2,
      degree: -2,
      healed: 0,
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.session.participants.target?.conditions).toHaveLength(2);
  });

  it("rejects modified Cure powers in the ordinary flow but does not require Tratamento", () => {
    expect(() =>
      executeCharacterCure(
        startedEncounter(),
        applyDamage(session()),
        request({
          actorCharacter: character("actor", [
            curePower({ modifiers: [modifierInstance("energizante")] }),
          ]),
        }),
      ),
    ).toThrow(/modifier.*not supported/i);

    const untrained = character("actor", [curePower()], { treatment: 0 });
    untrained.skills = [];
    expect(listCharacterCureOptions(untrained).cures).toHaveLength(1);
    expect(executeCharacterCure(
        startedEncounter(),
        applyDamage(session()),
        request({ actorCharacter: untrained }),
        () => 10,
      ).summary.checkTotal).toBe(15);
  });

  it.each([
    [3, 4, true],
    [0, 6, false],
    [-4, -4, false],
    [0, 0, true],
  ])("uses physical reach in preview and execution at (%i,%i)", (x, y, inReach) => {
    const state = startedEncounter();
    const encounter = {
      ...state,
      participants: {
        ...state.participants,
        actor: { ...state.participants.actor, position: { x: 0, y: 0 } },
        target: { ...state.participants.target, position: { x, y } },
      },
    };
    const input = request();
    const targets = listCharacterCureOptions(input.actorCharacter, [
      { participantId: "target", label: "target" },
    ], { encounter, actorId: "actor" }).targets;
    expect(targets).toHaveLength(inReach ? 1 : 0);
    const roll = vi.fn(() => 10);
    const apply = () => executeCharacterCure(encounter, applyDamage(session()), input, roll);
    if (inReach) expect(apply().summary.healed).toBe(2);
    else expect(apply).toThrow(/alcance/i);
    expect(roll).toHaveBeenCalledTimes(inReach ? 1 : 0);
  });

  it("does not offer ordinary Cure for a healthy target or through a wall", () => {
    const state = startedEncounter();
    const positioned = {
      ...state,
      participants: {
        ...state.participants,
        actor: { ...state.participants.actor, position: { x: 0, y: 0 } },
        target: { ...state.participants.target, position: { x: 5, y: 0 } },
      },
    };
    const input = request();
    const options = (encounter: typeof state, combat: ReturnType<typeof session>) =>
      listCharacterCureOptions(input.actorCharacter, [{ participantId: "target", label: "target" }], {
        encounter, actorId: "actor", session: combat,
      });
    expect(options(positioned, session()).targets).toHaveLength(0);
    const injured = applyDamage(session());
    expect(options(positioned, injured).targets).toHaveLength(1);
    const noStamina = {
      ...injured,
      participants: {
        ...injured.participants,
        target: { ...injured.participants.target, absentAbilities: ["VIG"] as const },
      },
    };
    expect(options(positioned, noStamina).targets).toHaveLength(0);
    expect(() => executeCharacterCure(positioned, noStamina, input)).toThrow(/Vigor/);
    const blocked = {
      ...positioned,
      lineOfEffectBlockers: [{ id: "wall", start: { x: 2, y: -2 }, end: { x: 2, y: 2 } }],
    };
    expect(options(blocked, injured).targets).toHaveLength(0);
    const roll = vi.fn(() => 20);
    expect(() => executeCharacterCure(blocked, injured, input, roll)).toThrow(/barreiras/);
    expect(roll).not.toHaveBeenCalled();
  });

  it("rejects an actor outside the active turn and an unlinked target", () => {
    expect(() =>
      executeCharacterCure(
        startedEncounter(),
        applyDamage(session()),
        request({ actorId: "target" }),
      ),
    ).toThrow(/active participant/i);

    expect(() =>
      executeCharacterCure(
        startedEncounter(),
        applyDamage(session()),
        request({ targetId: "missing" }),
      ),
    ).toThrow(/participants/i);
  });
});
