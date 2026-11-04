import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Effect, ModifierInstance, Power } from "@/modules/powers";
import {
  executeCharacterCureEnergizing,
  listCharacterCureEnergizingOptions,
} from "./execute-character-cure-energizing";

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
    id: "cure-energizing",
    name: "Cura Energizante",
    rank: 5,
    descriptors: ["biológico"],
    modifiers: [modifierInstance("energizante")],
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
  targetConditions = ["fatigado"],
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
  overrides: Partial<Parameters<typeof executeCharacterCureEnergizing>[2]> = {},
) {
  return {
    actorId: "actor",
    targetId: "target",
    powerId: "cure-energizing",
    effectId: "cura",
    actorCharacter: character("actor", [curePower()]),
    targetCharacter: character("target", []),
    ...overrides,
  };
}

describe("character Energizing Cure encounter integration", () => {
  it("lists only Energizing close Cure powers and character targets", () => {
    const options = listCharacterCureEnergizingOptions(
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
            modifierInstance("energizante"),
            modifierInstance("area"),
          ],
        }),
        curePower({
          id: "ranged-cure",
          effects: [cureEffect({ range: "distancia" })],
        }),
        curePower({
          id: "empathetic-cure",
          modifiers: [modifierInstance("empatico", "falha")],
        }),
      ]),
      [
        { participantId: "actor", label: "actor" },
        { participantId: "target", label: "target" },
      ],
    );

    expect(options.energizingCures).toEqual([
      expect.objectContaining({
        powerId: "cure-energizing",
        effectId: "cura",
        range: "close",
      }),
    ]);
    expect(options.targets).toEqual([
      { participantId: "actor", label: "actor" },
      { participantId: "target", label: "target" },
    ]);
  });

  it("recovers Fatigado and transfers it to another character", () => {
    const roller = vi.fn().mockReturnValue(20);
    const result = executeCharacterCureEnergizing(
      startedEncounter(),
      session(),
      request(),
      roller,
    );

    expect(result.summary).toMatchObject({
      mode: "energizing",
      outcome: "success",
      healed: 1,
      actor: { conditions: ["tonto", "fatigado"] },
      target: { conditions: [] },
    });
    expect(result.session.participants.actor?.conditions[1]).toMatchObject({
      conditionId: "fatigado",
      source: "cure:energizante",
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("recovers Exausto through the canonical two-degree rule", () => {
    const result = executeCharacterCureEnergizing(
      startedEncounter(),
      session({ targetConditions: ["exausto"] }),
      request(),
      () => 20,
    );

    expect(result.summary).toMatchObject({
      mode: "energizing",
      outcome: "success",
      healed: 1,
      target: { conditions: [] },
      actor: { conditions: ["tonto", "exausto"] },
    });
  });

  it("recovers damage before fatigue and does not transfer unrecovered fatigue", () => {
    const result = executeCharacterCureEnergizing(
      startedEncounter(),
      session({
        targetConditions: [
          "moribundo",
          "incapacitado",
          "abatido",
          "tonto",
          "fatigado",
        ],
      }),
      request(),
      () => 10,
    );

    expect(result.summary.healed).toBe(4);
    expect(result.summary.actor.conditions).toEqual(["tonto"]);
    expect(result.summary.target.conditions).toEqual(["fatigado"]);
  });

  it("consumes the action but leaves fatigue and transfer unchanged on failure", () => {
    const result = executeCharacterCureEnergizing(
      startedEncounter(),
      session(),
      request({
        actorCharacter: character("actor", [curePower()], {
          treatment: 1,
          intelligence: -20,
        }),
      }),
      () => 1,
    );

    expect(result.summary).toMatchObject({
      mode: "energizing",
      outcome: "failure",
      healed: 0,
      actor: { conditions: ["tonto"] },
      target: { conditions: ["fatigado"] },
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("does not use Energizante to remove the actor's own fatigue", () => {
    const roller = vi.fn().mockReturnValue(20);

    expect(() =>
      executeCharacterCureEnergizing(
        startedEncounter(),
        session({ actorConditions: ["fatigado"], targetConditions: [] }),
        request({
          targetId: "actor",
          targetCharacter: character("actor", []),
        }),
        roller,
      ),
    ).toThrow("power cure target has no recoverable damage");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects a Cure carrying Energizante plus another applied modifier", () => {
    expect(() =>
      executeCharacterCureEnergizing(
        startedEncounter(),
        session(),
        request({
          actorCharacter: character("actor", [
            curePower({
              modifiers: [
                modifierInstance("energizante"),
                modifierInstance("area"),
              ],
            }),
          ]),
        }),
      ),
    ).toThrow(/Energizing Cure/);
  });

  it("requires the encounter target to be linked to the supplied sheet", () => {
    expect(() =>
      executeCharacterCureEnergizing(
        startedEncounter(),
        session(),
        request({ targetCharacter: character("unlinked", []) }),
      ),
    ).toThrow("Energizing Cure target character is not authorized");
  });
});
