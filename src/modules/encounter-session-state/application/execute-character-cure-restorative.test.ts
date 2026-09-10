import { describe, expect, it } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Effect, ModifierInstance, Power } from "@/modules/powers";
import {
  executeCharacterCureRestorative,
  executeCharacterCureRestorativePersistent,
  listCharacterCureRestorativeOptions,
  listCharacterCureRestorativePersistentOptions,
} from "./execute-character-cure-restorative";

const cureEffect: Effect = {
  id: "cura",
  name: "Cura",
  baseCost: 2,
  description: "Restaura pontos removidos por Enfraquecer.",
  category: "geral",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

function modifierInstance(
  modifierId: string,
  type: ModifierInstance["modifier"]["type"] = "extra",
): ModifierInstance {
  return {
    id: `${modifierId}-1`,
    modifierId,
    modifier: {
      id: modifierId,
      name: modifierId,
      type,
      costPerRank: type === "falha" ? 0 : 1,
      description: "",
      appliesTo: ["cura"],
    },
    appliesTo: ["cura"],
  };
}

function curePower(
  id: string,
  modifiers: ModifierInstance[] = [modifierInstance("restaurativo")],
  descriptors: readonly string[] = ["biológico"],
  effect: Effect = cureEffect,
): Power {
  return {
    id,
    name: id,
    rank: 3,
    descriptors: [...descriptors],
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

function sessionWithLoss(): ReturnType<typeof createSessionState> {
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
      id: "target-dazed",
      participantId: "target",
      conditionId: "tonto",
      label: "Tonto",
      components: ["condition"],
      duration: { kind: "turns", remaining: 1 },
    },
  }).state;
  state = applySessionEvent(state, {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id: "target-strength-loss",
      participantId: "target",
      traitId: "forca",
      points: 5,
      maximum: 8,
      descriptors: ["biológico"],
      source: "power:weaken:effect:enfraquecer",
    },
  }).state;
  return applySessionEvent(state, {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id: "target-agility-loss",
      participantId: "target",
      traitId: "agilidade",
      points: 2,
      maximum: 6,
      descriptors: ["magia"],
      source: "power:weaken:effect:enfraquecer",
    },
  }).state;
}

function sessionWithIncurableLoss(): ReturnType<typeof createSessionState> {
  return applySessionEvent(sessionWithLoss(), {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id: "target-vigor-loss",
      participantId: "target",
      traitId: "vigor",
      points: 2,
      maximum: 4,
      incurable: true,
      descriptors: ["biológico"],
      source: "power:weaken:effect:enfraquecer",
    },
  }).state;
}

function request(
  overrides: Partial<
    Parameters<typeof executeCharacterCureRestorative>[2]
  > = {},
) {
  return {
    actorId: "actor",
    targetId: "target",
    powerId: "restorative",
    effectId: "cura",
    traitId: "forca",
    actorCharacter: character("actor", [curePower("restorative")]),
    ...overrides,
  };
}

describe("character Cure Restorative encounter integration", () => {
  it("lists only compatible, non-incurable weakened traits for Restorative Cure", () => {
    const session = sessionWithLoss();
    const options = listCharacterCureRestorativeOptions(
      character("actor", [
        curePower("restorative"),
        curePower("ordinary", []),
        curePower("persistent", [
          modifierInstance("restaurativo"),
          modifierInstance("persistente"),
        ]),
        curePower("ranged", [modifierInstance("restaurativo")], ["biológico"], {
          ...cureEffect,
          range: "distancia",
        }),
      ]),
      [
        {
          participantId: "target",
          label: "target",
          weakenedTraits: [
            ...(session.participants.target?.weakenedTraits ?? []),
            {
              id: "target-incurable",
              participantId: "target",
              traitId: "presenca",
              points: 2,
              maximum: 2,
              incurable: true,
            },
          ],
        },
      ],
    );

    expect(options.restorations).toEqual([
      {
        powerId: "restorative",
        effectId: "cura",
        label: "restorative",
        rank: 3,
        range: "close",
        targets: [
          {
            participantId: "target",
            label: "target",
            traits: [
              {
                traitId: "forca",
                label: "Força",
                points: 5,
                maximum: 8,
                descriptors: ["biológico"],
              },
            ],
          },
        ],
      },
    ]);
  });

  it("restores up to the Cure rank and preserves other loss and conditions", () => {
    const result = executeCharacterCureRestorative(
      startedEncounter(),
      sessionWithLoss(),
      request(),
    );

    expect(result.summary).toEqual({
      mode: "restorative",
      actorId: "actor",
      targetId: "target",
      powerId: "restorative",
      effectId: "cura",
      traitId: "forca",
      status: "restored",
      automatic: true,
      restoredPoints: 3,
      remainingPoints: 2,
      target: {
        conditions: ["tonto"],
        weakenedTraits: [
          { traitId: "forca", points: 2, maximum: 8 },
          { traitId: "agilidade", points: 2, maximum: 6 },
        ],
      },
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.engine.events).toEqual([
      {
        type: "apply-weakened-trait",
        weakenedTrait: expect.objectContaining({
          id: "target-strength-loss",
          points: 2,
        }),
      },
    ]);
    expect("checkTotal" in result.summary).toBe(false);
  });

  it("removes the selected loss when the Cure rank covers it", () => {
    const power = curePower("restorative", [modifierInstance("restaurativo")]);
    const result = executeCharacterCureRestorative(
      startedEncounter(),
      sessionWithLoss(),
      request({
        actorCharacter: character("actor", [{ ...power, rank: 5 }]),
        traitId: "forca",
      }),
    );

    expect(result.summary.restoredPoints).toBe(5);
    expect(result.summary.remainingPoints).toBe(0);
    expect(result.session.participants.target?.weakenedTraits).toEqual([
      expect.objectContaining({ traitId: "agilidade", points: 2 }),
    ]);
    expect(result.engine.events).toEqual([
      {
        type: "remove-weakened-trait",
        participantId: "target",
        weakenedTraitId: "target-strength-loss",
      },
    ]);
  });

  it("rejects invalid traits and unsupported profiles before consuming the action", () => {
    const encounter = startedEncounter();
    const session = sessionWithLoss();

    expect(() =>
      executeCharacterCureRestorative(
        encounter,
        session,
        request({ traitId: "agilidade" }),
      ),
    ).toThrow("descriptors do not match");

    expect(() =>
      executeCharacterCureRestorative(
        encounter,
        session,
        request({
          actorCharacter: character("actor", [
            curePower("restorative", [
              modifierInstance("restaurativo"),
              modifierInstance("persistente"),
            ]),
          ]),
        }),
      ),
    ).toThrow(/modifier/);

    expect(encounter.actionsByParticipant.actor.standard).toBe(1);
    expect(session.participants.target?.weakenedTraits).toHaveLength(2);
  });

  it("lists incurable loss only for the explicit Persistent restorative mode", () => {
    const targets = [
      {
        participantId: "target",
        label: "target",
        weakenedTraits: [
          {
            id: "target-vigor-loss",
            participantId: "target",
            traitId: "vigor",
            points: 2,
            maximum: 4,
            incurable: true,
            descriptors: ["biológico"],
          },
        ],
      },
    ];
    const persistentPower = curePower("persistent", [
      modifierInstance("restaurativo"),
      modifierInstance("persistente"),
    ]);

    expect(
      listCharacterCureRestorativeOptions(
        character("actor", [persistentPower]),
        targets,
      ).restorations,
    ).toEqual([]);
    expect(
      listCharacterCureRestorativePersistentOptions(
        character("actor", [persistentPower]),
        targets,
      ).restorations,
    ).toEqual([
      {
        powerId: "persistent",
        effectId: "cura",
        label: "persistent",
        rank: 3,
        range: "close",
        targets: [
          {
            participantId: "target",
            label: "target",
            traits: [
              {
                traitId: "vigor",
                label: "Vigor",
                points: 2,
                maximum: 4,
                descriptors: ["biológico"],
              },
            ],
          },
        ],
      },
    ]);
  });

  it("restores incurable loss through Persistent without rolling or mutating the sheet", () => {
    const result = executeCharacterCureRestorativePersistent(
      startedEncounter(),
      sessionWithIncurableLoss(),
      request({
        powerId: "persistent",
        traitId: "vigor",
        actorCharacter: character("actor", [
          curePower("persistent", [
            modifierInstance("restaurativo"),
            modifierInstance("persistente"),
          ]),
        ]),
      }),
    );

    expect(result.summary).toEqual({
      mode: "restorative-persistent",
      actorId: "actor",
      targetId: "target",
      powerId: "persistent",
      effectId: "cura",
      traitId: "vigor",
      status: "restored",
      automatic: true,
      restoredPoints: 2,
      remainingPoints: 0,
      target: {
        conditions: ["tonto"],
        weakenedTraits: [
          { traitId: "forca", points: 5, maximum: 8 },
          { traitId: "agilidade", points: 2, maximum: 6 },
        ],
      },
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.engine.events).toEqual([
      {
        type: "remove-weakened-trait",
        participantId: "target",
        weakenedTraitId: "target-vigor-loss",
      },
    ]);
    expect("checkTotal" in result.summary).toBe(false);
  });

  it("requires Persistent on the selected power for the persistent mode", () => {
    expect(() =>
      executeCharacterCureRestorativePersistent(
        startedEncounter(),
        sessionWithIncurableLoss(),
        request({ powerId: "restorative", traitId: "vigor" }),
      ),
    ).toThrow(/Persistente/);
  });
});
