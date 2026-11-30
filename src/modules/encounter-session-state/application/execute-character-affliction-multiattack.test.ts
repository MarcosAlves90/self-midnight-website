import { storeAttackTradeoffStance } from "../../session-state/domain/attack-tradeoff-stance";
import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
  declarePowerAttackManeuver,
} from "@/modules/encounter-state";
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

function closeRangePower(power: Power): Power {
  return {
    ...power,
    effects: power.effects.map((effect) => ({
      ...effect,
      range: "perto" as const,
    })),
  };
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
  > & { powerAttackPenalty?: number } = {},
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

  it("applies a shared Power Attack bonus to each Affliction Multiattack rank", () => {
    const actorCharacter = character("actor");
    const state = applySessionEvent(session(), {
      type: "apply-temporary-modifier",
      modifier: {
        id: "aid:actor:target-1:1",
        participantId: "actor",
        label: "Aid",
        value: 2,
        appliesTo: ["ataque"],
        appliesToDescriptors: ["target-1"],
        consumption: "next-applicable-check",
        source: "aid",
      },
    }).state;
    const rollD20 = vi
      .fn()
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(8);

    const result = executeCharacterAfflictionMultiattack(
      startedEncounter(),
      state,
      request({
        actorCharacter,
        powerAttackPenalty: 1,
      }),
      rollD20,
    );

    expect(result.summary).toMatchObject({
      powerAttackPenalty: 1,
      effectiveAfflictionRank: 6,
      attacks: [
        { targetId: "target-1", attackTotal: 15, outcome: "miss" },
        {
          targetId: "target-2",
          attackTotal: 21,
          outcome: "hit",
          resistance: { difficultyClass: 16, outcome: "failed" },
        },
      ],
    });
    expect(result.encounter.afflictionRecoverySchedule?.pending).toHaveLength(
      1,
    );
    expect(
      result.encounter.afflictionRecoverySchedule?.pending[0]?.request
        .difficulty?.value,
    ).toBe(16);
    expect(result.session.participants.actor?.temporaryModifiers).toEqual([]);
    expect(rollD20).toHaveBeenCalledTimes(3);
  });

  it("caps shared N against the minimum pre-target-count bonus and reuses posture", () => {
    const actorCharacter = character("actor");
    actorCharacter.advantages = [
      { id: "pa", advantageId: "ataque_poderoso", ranks: 1 },
    ];
    const state = applySessionEvent(session(), {
      type: "apply-temporary-modifier",
      modifier: {
        id: "aid:actor:target-1:2",
        participantId: "actor",
        label: "Aid",
        value: 2,
        appliesTo: ["ataque"],
        appliesToDescriptors: ["target-1"],
        consumption: "next-applicable-check",
        source: "aid",
      },
    }).state;
    const invalidRoll = vi.fn();
    const before = structuredClone(state);

    expect(() =>
      executeCharacterAfflictionMultiattack(
        startedEncounter(),
        state,
        request({ actorCharacter, powerAttackPenalty: 5 }),
        invalidRoll,
      ),
    ).toThrow(/Power Attack/i);
    expect(invalidRoll).not.toHaveBeenCalled();
    expect(state).toEqual(before);

    const valid = executeCharacterAfflictionMultiattack(
      declarePowerAttackManeuver(startedEncounter(), "actor", 4),
      session(),
      request({ actorCharacter }),
      vi.fn().mockReturnValue(20),
    );
    expect(valid.summary).toMatchObject({
      powerAttackPenalty: 4,
      effectiveAfflictionRank: 9,
    });
  });

  it("includes applicable non-Aid temporary attack modifiers in the live cap and checks", () => {
    const actorCharacter = character("actor");
    actorCharacter.advantages = [
      { id: "pa", advantageId: "ataque_poderoso", ranks: 1 },
    ];
    const withFirstTargetBonus = applySessionEvent(session(), {
      type: "apply-temporary-modifier",
      modifier: {
        id: "scene:attack:target-1",
        participantId: "actor",
        label: "Bônus de cena",
        value: 1,
        appliesTo: ["ataque"],
        appliesToDescriptors: ["target-1"],
        consumption: "next-applicable-check",
        source: "scene-effect",
      },
    }).state;
    const state = applySessionEvent(withFirstTargetBonus, {
      type: "apply-temporary-modifier",
      modifier: {
        id: "scene:attack:target-2",
        participantId: "actor",
        label: "Bônus de cena",
        value: 1,
        appliesTo: ["ataque"],
        appliesToDescriptors: ["target-2"],
        consumption: "next-applicable-check",
        source: "scene-effect",
      },
    }).state;
    const rollD20 = vi.fn().mockReturnValue(20);

    const result = executeCharacterAfflictionMultiattack(
      startedEncounter(),
      state,
      request({ actorCharacter, powerAttackPenalty: 5 }),
      rollD20,
    );

    expect(result.summary).toMatchObject({
      powerAttackPenalty: 5,
      effectiveAfflictionRank: 10,
      attacks: [
        { targetId: "target-1", attackTotal: 18 },
        { targetId: "target-2", attackTotal: 18 },
      ],
    });
    expect(result.session.participants.actor?.temporaryModifiers).toEqual([]);
  });

  it("rejects a malformed active Power Attack posture before rolling", () => {
    const encounter = startedEncounter();
    (
      encounter.participants.actor as unknown as {
        powerAttackManeuver: unknown;
      }
    ).powerAttackManeuver = {};
    const rollD20 = vi.fn();

    expect(() =>
      executeCharacterAfflictionMultiattack(
        encounter,
        session(),
        request(),
        rollD20,
      ),
    ).toThrow(/Power Attack.*invalid/i);
    expect(rollD20).not.toHaveBeenCalled();
  });

  it.each([
    [
      "absent Dexterity",
      "ranged",
      ["DES"],
      undefined,
      "absent Dexterity cannot make physical attacks",
    ],
    [
      "absent Fighting",
      "close",
      ["LUT"],
      undefined,
      "absent Fighting cannot make close attacks",
    ],
    [
      "debilitated Fighting",
      "close",
      [],
      "debilitated-fighting",
      "debilitated Fighting cannot make close attacks",
    ],
  ] as const)(
    "rejects %s attack before rolling",
    (_label, range, absentAbilities, conditionId, message) => {
      const basePower = multiattackAfflictionPower();
      const power = range === "close" ? closeRangePower(basePower) : basePower;
      const actorCharacter = character("actor", power);
      let state = session({ actor: absentAbilities });
      if (conditionId !== undefined) {
        state = applySessionEvent(state, {
          type: "apply-condition",
          condition: {
            id: "actor-debilitated-fighting",
            participantId: "actor",
            conditionId,
            label: "Debilitated Fighting",
            components: ["condition"],
          },
        }).state;
      }
      state = applySessionEvent(state, {
        type: "apply-temporary-modifier",
        modifier: {
          id: "aid:actor:target-1:attack-restriction",
          participantId: "actor",
          label: "Aid",
          value: 1,
          appliesTo: ["ataque"],
          appliesToDescriptors: ["target-1"],
          consumption: "next-applicable-check",
          source: "aid",
        },
      }).state;
      const encounter = startedEncounter();
      const beforeEncounter = structuredClone(encounter);
      const beforeSession = structuredClone(state);
      const rollD20 = vi.fn();

      expect(() =>
        executeCharacterAfflictionMultiattack(
          encounter,
          state,
          request({ actorCharacter, powerId: power.id, powerAttackPenalty: 1 }),
          rollD20,
        ),
      ).toThrow(message);
      expect(rollD20).not.toHaveBeenCalled();
      expect(encounter).toEqual(beforeEncounter);
      expect(state).toEqual(beforeSession);
    },
  );

  it("applies an impaired condition once and records target-scoped modifier consumption in order", () => {
    const actorCharacter = character("actor");
    actorCharacter.advantages = [
      { id: "pa", advantageId: "ataque_poderoso", ranks: 1 },
    ];
    let state = applySessionEvent(session(), {
      type: "apply-condition",
      condition: {
        id: "actor-impaired",
        participantId: "actor",
        conditionId: "impaired",
        label: "Impaired",
        components: ["check"],
      },
    }).state;
    for (const [targetId, source] of [
      ["target-1", "scene:attack:target-1"],
      ["target-1", "aid:actor:target-1:ordered"],
      ["target-2", "scene:attack:target-2"],
      ["target-2", "aid:actor:target-2:ordered"],
    ] as const) {
      state = applySessionEvent(state, {
        type: "apply-temporary-modifier",
        modifier: {
          id: source,
          participantId: "actor",
          label: source.startsWith("aid:") ? "Aid" : "Bônus de cena",
          value: 2,
          appliesTo: ["ataque"],
          appliesToDescriptors: [targetId],
          consumption: "next-applicable-check",
          source: source.startsWith("aid:") ? "aid" : "scene-effect",
        },
      }).state;
    }

    const result = executeCharacterAfflictionMultiattack(
      startedEncounter(),
      state,
      request({ actorCharacter, powerAttackPenalty: 5 }),
      vi.fn().mockReturnValue(20),
    );

    expect(result.summary).toMatchObject({
      powerAttackPenalty: 5,
      effectiveAfflictionRank: 10,
      attacks: [
        { targetId: "target-1", attackTotal: 19 },
        { targetId: "target-2", attackTotal: 19 },
      ],
    });
    expect(
      result.engine.events.flatMap((event) =>
        event.type === "remove-temporary-modifier" ? [event.modifierId] : [],
      ),
    ).toEqual([
      "scene:attack:target-1",
      "aid:actor:target-1:ordered",
      "scene:attack:target-2",
      "aid:actor:target-2:ordered",
    ]);
  });
});

it("rejects a Multiattack follow-up while a direct combat stance is locked", () => {
  const encounter = startedEncounter();
  const initial = storeAttackTradeoffStance(session(), "actor", { maneuver: "defensive", amount: 2 });
  const roll = vi.fn(() => 12);
  expect(() => executeCharacterAfflictionMultiattack(encounter, initial, request({ powerAttackPenalty: 1 }), roll))
    .toThrow("manobra continua ativa");
  expect(roll).not.toHaveBeenCalled();
  expect(initial.participants.actor.attackTradeoffStance).toEqual({ maneuver: "defensive", amount: 2 });
});

it("enrolls only the confirmed hit despite initial resistance, never the missed Multiattack target", () => {
  const power = powerWithModifier("concentracao-aflicao");
  const initial = executeCharacterAfflictionMultiattack(startedEncounter(), session(), request({
    powerId: power.id, actorCharacter: character("actor", power),
  }), vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(18).mockReturnValueOnce(20));
  expect(initial.summary.attacks.map(({ outcome }) => outcome)).toEqual(["miss", "hit"]);
  expect(initial.summary.attacks[1].resistance?.outcome).toBe("resisted");
  expect(initial.encounter.concentrationAfflictions).toMatchObject([{
    targetId: "target-2", effectRank: 5, maintenanceGroupId: "encounter:multiattack-affliction",
  }]);
});
