import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import {
  applySessionEvent,
  createSessionState,
  type AbilityId,
} from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import {
  executeCharacterAfflictionMultiattack,
  listCharacterAfflictionMultiattackOptions,
} from "./execute-character-affliction-multiattack";

const attributes = [
  ["FOR", 1],
  ["VIG", 2],
  ["AGI", 3],
  ["DES", 4],
  ["LUT", 5],
  ["INT", 0],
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

function multiattackAfflictionPower(overrides: Partial<Power> = {}): Power {
  return {
    id: "multi-stun",
    name: "Pulso Neural Múltiplo",
    rank: 5,
    descriptors: ["mental"],
    modifiers: [
      {
        id: "multiattack-1",
        modifierId: "multiataque",
        modifier: {
          id: "multiataque",
          name: "Multiataque",
          type: "extra",
          costPerRank: 1,
          description: "Atinge múltiplos alvos.",
        },
      },
    ],
    effects: [
      {
        id: "aflicao",
        name: "Aflição",
        baseCost: 1,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "distancia",
        duration: "instantaneo",
      },
    ],
    effectOptions: {
      aflicao: {
        aflicaoResistencia: "vontade",
        aflicaoGrau1: "tonto",
        aflicaoGrau2: "atordoado",
        aflicaoGrau3: "incapacitado",
      },
    },
    ...overrides,
  };
}

function ordinaryAfflictionPower(): Power {
  return multiattackAfflictionPower({
    id: "ordinary-stun",
    name: "Pulso Neural",
    modifiers: [],
  });
}

function powerWithModifier(modifierId: string): Power {
  return multiattackAfflictionPower({
    id: `${modifierId}-multi-stun`,
    modifiers: [
      ...multiattackAfflictionPower().modifiers,
      {
        id: `${modifierId}-1`,
        modifierId,
        modifier: {
          id: modifierId,
          name: modifierId,
          type: "extra",
          costPerRank: 1,
          description: "",
        },
      },
    ],
  });
}

function character(
  id: string,
  power = multiattackAfflictionPower(),
  defenseOverrides: Partial<CharacterDocument["defenses"]> = {},
): CharacterDocument {
  return {
    id: `char-${id}`,
    userId: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes: structuredClone(attributes),
    skills: [],
    powers: [power],
    advantages: [],
    status: { powerLevel: 10, extraPoints: 0 },
    defenses: {
      aparar: 0,
      esquiva: 0,
      fortitude: 0,
      resistencia: 0,
      vontade: 0,
      ...defenseOverrides,
    },
    customDescriptors: [],
  };
}

function startedEncounter() {
  let state = createEncounterState("encounter");
  for (const [id, initiative] of [
    ["actor", 20],
    ["target-1", 10],
    ["target-2", 1],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id, label: id, initiative, characterId: `char-${id}` },
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function session(
  absentAbilitiesByParticipant: Readonly<
    Partial<Record<string, readonly AbilityId[]>>
  > = {},
) {
  let state = createSessionState();
  for (const id of ["actor", "target-1", "target-2"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
      ...(absentAbilitiesByParticipant[id]?.length
        ? { absentAbilities: absentAbilitiesByParticipant[id] }
        : {}),
    }).state;
  }
  return state;
}

function request(
  overrides: Partial<
    Parameters<typeof executeCharacterAfflictionMultiattack>[2]
  > = {},
) {
  return {
    actorId: "actor",
    targetIds: ["target-1", "target-2"],
    powerId: "multi-stun",
    effectId: "aflicao",
    conditionInstanceIdPrefix: "encounter:multiattack-affliction",
    actorCharacter: character("actor"),
    targetCharacters: {
      "target-1": character("target-1", multiattackAfflictionPower(), {
        esquiva: 20,
      }),
      "target-2": character("target-2"),
    },
    ...overrides,
  };
}

describe("character Multiattack Affliction encounter integration", () => {
  it("lists only isolated multiple-target Affliction variants", () => {
    expect(
      listCharacterAfflictionMultiattackOptions({
        powers: [
          multiattackAfflictionPower(),
          ordinaryAfflictionPower(),
          powerWithModifier("area"),
          powerWithModifier("teleguiado"),
          powerWithModifier("efeito-secundario"),
          powerWithModifier("dividido"),
          powerWithModifier("progressiva"),
          powerWithModifier("concentracao"),
          powerWithModifier("cumulativo"),
          powerWithModifier("condicao-extra"),
          powerWithModifier("grau-limitado"),
          powerWithModifier("recuperacao-instantanea"),
          powerWithModifier("sonifero"),
        ],
      }),
    ).toEqual([
      {
        powerId: "multi-stun",
        effectId: "aflicao",
        label: "Pulso Neural Múltiplo",
        rank: 5,
        range: "ranged",
        resistance: "vontade",
      },
    ]);
  });

  it("resolves independent attacks, resistance, stages, and recovery in target order", () => {
    const rollD20 = vi
      .fn()
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(8);

    const result = executeCharacterAfflictionMultiattack(
      startedEncounter(),
      session(),
      request(),
      rollD20,
    );

    expect(result.summary.mode).toBe("multiattack");
    expect(result.summary.targetIds).toEqual(["target-1", "target-2"]);
    expect(result.summary.attacks).toHaveLength(2);
    expect(result.summary.attacks[0]).toMatchObject({
      targetId: "target-1",
      outcome: "miss",
      attackTotal: 3,
      defenseClass: 33,
      appliedStage: null,
    });
    expect(result.summary.attacks[0].resistance).toBeUndefined();
    expect(result.summary.attacks[1]).toMatchObject({
      targetId: "target-2",
      outcome: "hit",
      attackTotal: 22,
      defenseClass: 13,
      resistance: {
        save: "vontade",
        outcome: "failed",
        difficultyClass: 15,
      },
    });
    expect(result.summary.attacks[1].appliedStage).not.toBeNull();
    expect(rollD20).toHaveBeenCalledTimes(3);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.session.participants["target-2"]?.conditions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ conditionId: "atordoado" }),
      ]),
    );
    expect(result.encounter.afflictionRecoverySchedule?.pending.length).toBe(1);
  });

  it("preserves canonical automatic-failure outcomes without inventing a condition", () => {
    const rollD20 = vi
      .fn()
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(20);

    const result = executeCharacterAfflictionMultiattack(
      startedEncounter(),
      session({ "target-2": ["PRO"] }),
      request(),
      rollD20,
    );

    expect(result.summary.attacks[0]).toMatchObject({
      targetId: "target-1",
      outcome: "hit",
    });
    expect(result.summary.attacks[1]).toMatchObject({
      targetId: "target-2",
      outcome: "automatic-failure",
      automaticFailure: {
        outcome: "failed",
        absentAbilities: ["PRO"],
      },
      appliedStage: null,
    });
    expect(rollD20).toHaveBeenCalledTimes(3);
    expect(result.session.participants["target-2"]?.conditions).toEqual([]);
  });

  it.each([
    ["fewer than two targets", ["target-1"]],
    ["duplicate targets", ["target-1", "target-1"]],
    ["self target", ["actor", "target-1"]],
  ] as const)("rejects %s before rolling", (_label, targetIds) => {
    const rollD20 = vi.fn();

    expect(() =>
      executeCharacterAfflictionMultiattack(
        startedEncounter(),
        session(),
        request({ targetIds }),
        rollD20,
      ),
    ).toThrow();
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects a power with unsupported modifiers before rolling", () => {
    const rollD20 = vi.fn();

    expect(() =>
      executeCharacterAfflictionMultiattack(
        startedEncounter(),
        session(),
        request({
          powerId: "area-multi-stun",
          actorCharacter: character("actor", powerWithModifier("area")),
        }),
        rollD20,
      ),
    ).toThrow(/Área|area/i);
    expect(rollD20).not.toHaveBeenCalled();
  });
});
