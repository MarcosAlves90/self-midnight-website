import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Effect, ModifierInstance, Power } from "@/modules/powers";
import {
  executeCharacterCureAfflictionRecovery,
  listCharacterCureAfflictionRecoveryOptions,
} from "./execute-character-cure-affliction-recovery";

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

const afflictionEffect: Effect = {
  id: "aflicao",
  name: "Aflição",
  baseCost: 1,
  description: "Impõe condições progressivas.",
  category: "ataque",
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
  id = "cure",
  modifiers: ModifierInstance[] = [],
): Power {
  return {
    id,
    name: "Cura Revigorante",
    rank: 7,
    descriptors: ["biológico"],
    modifiers,
    effects: [cureEffect],
  };
}

const afflictionPower: Power = {
  id: "affliction",
  name: "Laço incapacitante",
  rank: 5,
  descriptors: [],
  modifiers: [],
  effects: [afflictionEffect],
  effectOptions: {
    aflicao: {
      aflicaoResistencia: "fortitude",
      aflicaoGrau1: "tonto",
      aflicaoGrau2: "atordoado",
      aflicaoGrau3: "incapacitado",
    },
  },
};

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
    ["source", 10],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id, label: id, initiative, characterId: `char-${id}` },
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function sessionWithAffliction(stage = 3) {
  let state = createSessionState();
  for (const id of ["actor", "target", "source"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return applySessionEvent(state, {
    type: "apply-condition",
    condition: {
      id: `target-affliction-${stage}`,
      participantId: "target",
      conditionId: stage === 3 ? "incapacitado" : "tonto",
      label: stage === 3 ? "Incapacitado" : "Tonto",
      components: ["condition"],
      source: "power:affliction:effect:aflicao",
      stage,
    },
  }).state;
}

function sourceCharacters() {
  return {
    actor: character("actor", [curePower()]),
    target: character("target", []),
    source: character("source", [afflictionPower]),
  };
}

function request(
  overrides: Partial<
    Parameters<typeof executeCharacterCureAfflictionRecovery>[2]
  > = {},
) {
  return {
    actorId: "actor",
    targetId: "target",
    powerId: "cure",
    effectId: "cura",
    afflictionSourceParticipantId: "source",
    afflictionPowerId: "affliction",
    afflictionEffectId: "aflicao",
    actorCharacter: character("actor", [curePower()]),
    targetCharacter: character("target", []),
    afflictionSourceCharacter: character("source", [afflictionPower]),
    ...overrides,
  };
}

describe("character Cure Affliction Recovery encounter integration", () => {
  it("lists only ordinary Cure powers with source-backed third-degree targets", () => {
    const session = sessionWithAffliction();
    const options = listCharacterCureAfflictionRecoveryOptions(
      character("actor", [
        curePower(),
        curePower("modified", [modifierInstance("area")]),
      ]),
      session,
      [{ participantId: "target", label: "target" }],
      sourceCharacters(),
    );

    expect(options).toEqual([
      {
        powerId: "cure",
        effectId: "cura",
        label: "Cura Revigorante",
        rank: 7,
        range: "close",
        targets: [
          {
            participantId: "target",
            label: "target",
            sources: [
              {
                sourceParticipantId: "source",
                afflictionPowerId: "affliction",
                afflictionEffectId: "aflicao",
                label: "Laço incapacitante",
                rank: 5,
                conditions: ["incapacitado"],
              },
            ],
          },
        ],
      },
    ]);
  });

  it("resolves a source-backed third-degree recovery with one Cure check and action", () => {
    const roll = vi.fn(() => 8);
    const result = executeCharacterCureAfflictionRecovery(
      startedEncounter(),
      sessionWithAffliction(),
      request(),
      roll,
    );

    expect(result.summary).toEqual({
      mode: "affliction-recovery",
      actorId: "actor",
      targetId: "target",
      powerId: "cure",
      effectId: "cura",
      afflictionSourceParticipantId: "source",
      afflictionPowerId: "affliction",
      afflictionEffectId: "aflicao",
      outcome: "success",
      checkTotal: 15,
      difficultyClass: 15,
      degree: 0,
      status: "ended",
      recovered: true,
      target: { conditions: [] },
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.engine.events).toEqual([
      {
        type: "remove-condition",
        participantId: "target",
        conditionInstanceId: "target-affliction-3",
      },
    ]);
    expect(roll).toHaveBeenCalledTimes(1);
  });

  it("consumes the action but preserves the source condition after a failed check", () => {
    const before = sessionWithAffliction();
    const result = executeCharacterCureAfflictionRecovery(
      startedEncounter(),
      before,
      request(),
      () => 1,
    );

    expect(result.summary).toMatchObject({
      outcome: "failure",
      status: "maintained",
      recovered: false,
      checkTotal: 8,
      difficultyClass: 15,
    });
    expect(result.session).toBe(before);
    expect(result.engine.events).toEqual([]);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.session.participants.target?.conditions).toHaveLength(1);
  });

  it("rejects self-help, non-third-degree, modified Cure and forged source linkage before rolling", () => {
    const roll = vi.fn(() => 20);
    expect(() =>
      executeCharacterCureAfflictionRecovery(
        startedEncounter(),
        sessionWithAffliction(),
        request({ targetId: "actor" }),
        roll,
      ),
    ).toThrow(/outside help/i);

    expect(() =>
      executeCharacterCureAfflictionRecovery(
        startedEncounter(),
        sessionWithAffliction(2),
        request(),
        roll,
      ),
    ).toThrow(/third-degree/i);

    expect(() =>
      executeCharacterCureAfflictionRecovery(
        startedEncounter(),
        sessionWithAffliction(),
        request({
          actorCharacter: character("actor", [
            curePower("modified", [modifierInstance("area")]),
          ]),
        }),
        roll,
      ),
    ).toThrow(/modifier/i);

    expect(() =>
      executeCharacterCureAfflictionRecovery(
        startedEncounter(),
        sessionWithAffliction(),
        request({
          afflictionSourceCharacter: character("other-user", [
            afflictionPower,
          ]),
        }),
        roll,
      ),
    ).toThrow(/authorized|source/i);

    expect(roll).not.toHaveBeenCalled();
  });
});
