import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Effect, ModifierInstance, Power } from "@/modules/powers";
import {
  executeCharacterCureResurrection,
  listCharacterCureResurrectionOptions,
} from "./execute-character-cure-resurrection";

const attributes = [
  {
    id: "INT",
    name: "Intelecto",
    abbreviation: "INT",
    color: "",
    value: 3,
    type: "attribute" as const,
  },
];

const cureEffect: Effect = {
  id: "cura",
  name: "Cura",
  baseCost: 2,
  description: "Recupera condições.",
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
  id = "resurrection",
  modifiers: ModifierInstance[] = [modifierInstance("ressurreicao")],
): Power {
  return {
    id,
    name: "Cura da Vida",
    rank: 5,
    descriptors: ["biológico"],
    modifiers,
    effects: [cureEffect],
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
    attributes,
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

function sessionWithDeadTarget() {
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
      id: "target-dead",
      participantId: "target",
      conditionId: "morto",
      label: "Morto",
      components: ["condition"],
      duration: { kind: "permanent" },
    },
  }).state;
}

function request(
  overrides: Partial<
    Parameters<typeof executeCharacterCureResurrection>[2]
  > = {},
) {
  return {
    actorId: "actor",
    targetId: "target",
    powerId: "resurrection",
    effectId: "cura",
    minutesSinceDeath: 4,
    actorCharacter: character("actor", [curePower()]),
    targetCharacter: character("target", []),
    ...overrides,
  };
}

describe("character Cure Resurrection encounter integration", () => {
  it("lists only isolated Resurrection Cure powers for current Morto targets", () => {
    const options = listCharacterCureResurrectionOptions(
      character("actor", [
        curePower(),
        curePower("ordinary", []),
        curePower("combined", [
          modifierInstance("ressurreicao"),
          modifierInstance("persistente"),
        ]),
      ]),
      sessionWithDeadTarget(),
      [{ participantId: "target", label: "target" }],
    );

    expect(options).toEqual({
      resurrections: [
        {
          powerId: "resurrection",
          effectId: "cura",
          label: "Cura da Vida",
          rank: 5,
          range: "close",
          targets: [{ participantId: "target", label: "target" }],
        },
      ],
      targets: [{ participantId: "target", label: "target" }],
    });
  });

  it("restores Morto as Incapacitado with one CD 20 check and one action", () => {
    const roll = vi.fn(() => 15);
    const result = executeCharacterCureResurrection(
      startedEncounter(),
      sessionWithDeadTarget(),
      request(),
      roll,
    );

    expect(result.summary).toEqual(
      expect.objectContaining({
        mode: "resurrection",
        actorId: "actor",
        targetId: "target",
        powerId: "resurrection",
        effectId: "cura",
        minutesSinceDeath: 4,
        outcome: "success",
        checkTotal: 30,
        difficultyClass: 20,
        status: "restored",
        recovered: true,
        retryRequiresExtraEffort: false,
        target: { conditions: ["incapacitado"] },
      }),
    );
    expect(result.summary.degree).toEqual(expect.any(Number));
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.engine.events).toHaveLength(2);
    expect(roll).toHaveBeenCalledTimes(1);
  });

  it("consumes the action but preserves Morto after a failed check", () => {
    const result = executeCharacterCureResurrection(
      startedEncounter(),
      sessionWithDeadTarget(),
      request(),
      () => 1,
    );

    expect(result.summary).toEqual(
      expect.objectContaining({
        mode: "resurrection",
        outcome: "failure",
        status: "failed",
        recovered: false,
        retryRequiresExtraEffort: true,
        target: { conditions: ["morto"] },
      }),
    );
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.engine.events).toEqual([]);
  });

  it("rejects the rank boundary, unsupported combinations and non-Morto targets before rolling", () => {
    const roll = vi.fn(() => 20);
    const encounter = startedEncounter();
    const session = sessionWithDeadTarget();

    expect(() =>
      executeCharacterCureResurrection(
        encounter,
        session,
        request({ minutesSinceDeath: 5 }),
        roll,
      ),
    ).toThrow(/outside rank window/i);
    expect(() =>
      executeCharacterCureResurrection(
        startedEncounter(),
        sessionWithDeadTarget(),
        request({
          actorCharacter: character("actor", [
            curePower("resurrection", [
              modifierInstance("ressurreicao"),
              modifierInstance("persistente"),
            ]),
          ]),
        }),
        roll,
      ),
    ).toThrow(/modifier/i);
    expect(() =>
      executeCharacterCureResurrection(
        startedEncounter(),
        applySessionEvent(sessionWithDeadTarget(), {
          type: "remove-condition",
          participantId: "target",
          conditionInstanceId: "target-dead",
        }).state,
        request(),
        roll,
      ),
    ).toThrow(/Morto|dead/i);

    expect(roll).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant.actor.standard).toBe(1);
  });
});
