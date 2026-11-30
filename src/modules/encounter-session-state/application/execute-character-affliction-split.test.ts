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
  executeCharacterAfflictionSplit,
  listCharacterAfflictionSplitOptions,
} from "./execute-character-affliction-split";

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

function splitAfflictionPower(overrides: Partial<Power> = {}): Power {
  return {
    id: "split-stun",
    name: "Pulso Neural Dividido",
    rank: 5,
    descriptors: ["mental"],
    modifiers: [
      {
        id: "split-1",
        modifierId: "dividido",
        modifier: {
          id: "dividido",
          name: "Dividido",
          type: "extra",
          costPerRank: 1,
          description: "Divide o efeito entre alvos.",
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
  return splitAfflictionPower({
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
  return splitAfflictionPower({
    id: modifierId + "-split-stun",
    modifiers: [
      ...splitAfflictionPower().modifiers,
      {
        id: modifierId + "-1",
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
  power = splitAfflictionPower(),
  defenseOverrides: Partial<CharacterDocument["defenses"]> = {},
): CharacterDocument {
  return {
    id: "char-" + id,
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
      participant: { id, label: id, initiative, characterId: "char-" + id },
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
  overrides: Partial<Parameters<typeof executeCharacterAfflictionSplit>[2]> & {
    powerAttackPenalty?: number;
  } = {},
) {
  return {
    actorId: "actor",
    targetIds: ["target-1", "target-2"],
    targetRanks: [2, 3],
    powerId: "split-stun",
    effectId: "aflicao",
    conditionInstanceIdPrefix: "encounter:split-affliction",
    actorCharacter: character("actor"),
    targetCharacters: {
      "target-1": character("target-1", splitAfflictionPower(), {
        esquiva: 20,
      }),
      "target-2": character("target-2"),
    },
    ...overrides,
  };
}

describe("character Split Affliction encounter integration", () => {
  it("lists only isolated Split Affliction variants", () => {
    expect(
      listCharacterAfflictionSplitOptions({
        powers: [
          splitAfflictionPower(),
          ordinaryAfflictionPower(),
          powerWithModifier("multiataque"),
          powerWithModifier("area"),
          powerWithModifier("teleguiado"),
          powerWithModifier("efeito-secundario"),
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
        powerId: "split-stun",
        effectId: "aflicao",
        label: "Pulso Neural Dividido",
        rank: 5,
        splitRank: 1,
        maxTargets: 2,
        range: "ranged",
        resistance: "vontade",
      },
    ]);
  });

  it("resolves independent attacks, resistance, stages, and recovery in target order", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(8);

    const result = executeCharacterAfflictionSplit(
      startedEncounter(),
      session(),
      request(),
      rollD20,
    );

    expect(result.summary.mode).toBe("split");
    expect(result.summary.targetIds).toEqual(["target-1", "target-2"]);
    expect(result.summary.targetRanks).toEqual([2, 3]);
    expect(result.summary.attacks).toHaveLength(2);
    expect(result.summary.attacks[0]).toMatchObject({
      targetId: "target-1",
      rank: 2,
      outcome: "miss",
      appliedStage: null,
    });
    expect(result.summary.attacks[0].resistance).toBeUndefined();
    expect(result.summary.attacks[1]).toMatchObject({
      targetId: "target-2",
      rank: 3,
      outcome: "hit",
      resistance: {
        save: "vontade",
        outcome: "failed",
        difficultyClass: 13,
      },
    });
    expect(result.summary.attacks[1].appliedStage).not.toBeNull();
    expect(rollD20).toHaveBeenCalledTimes(2);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.session.participants["target-2"]?.conditions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ conditionId: "tonto" }),
      ]),
    );
    expect(result.encounter.afflictionRecoverySchedule?.pending.length).toBe(1);
  });

  it("preserves canonical automatic-failure outcomes without inventing a condition", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(20);

    const result = executeCharacterAfflictionSplit(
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
      rank: 3,
      outcome: "automatic-failure",
      automaticFailure: {
        outcome: "failed",
        absentAbilities: ["PRO"],
      },
      appliedStage: null,
    });
    expect(rollD20).toHaveBeenCalledTimes(2);
    expect(result.session.participants["target-2"]?.conditions).toEqual([]);
  });

  it.each([
    ["fewer than two targets", ["target-1"], [5]],
    ["duplicate targets", ["target-1", "target-1"], [2, 3]],
    [
      "allocation does not preserve effect rank",
      ["target-1", "target-2"],
      [1, 1],
    ],
  ] as const)("rejects %s before rolling", (_label, targetIds, targetRanks) => {
    const rollD20 = vi.fn();

    expect(() =>
      executeCharacterAfflictionSplit(
        startedEncounter(),
        session(),
        request({ targetIds, targetRanks }),
        rollD20,
      ),
    ).toThrow();
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects a power with unsupported modifiers before rolling", () => {
    const rollD20 = vi.fn();

    expect(() =>
      executeCharacterAfflictionSplit(
        startedEncounter(),
        session(),
        request({
          powerId: "area-split-stun",
          actorCharacter: character("actor", powerWithModifier("area")),
        }),
        rollD20,
      ),
    ).toThrow(/Área|area/i);
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("allocates one Power Attack rank budget across Affliction Split targets", () => {
    const state = applySessionEvent(session(), {
      type: "apply-temporary-modifier",
      modifier: {
        id: "aid:actor:target-1:split",
        participantId: "actor",
        label: "Aid",
        value: 1,
        appliesTo: ["ataque"],
        appliesToDescriptors: ["target-1"],
        consumption: "next-applicable-check",
        source: "aid",
      },
    }).state;
    const rollD20 = vi
      .fn()
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(8)
      .mockReturnValueOnce(8);
    const requestWithPowerAttack = request({
      targetRanks: [3, 4],
      powerAttackPenalty: 2,
      targetCharacters: {
        "target-1": character("target-1", splitAfflictionPower(), {
          esquiva: 0,
        }),
        "target-2": character("target-2"),
      },
    });

    const result = executeCharacterAfflictionSplit(
      startedEncounter(),
      state,
      requestWithPowerAttack,
      rollD20,
    );

    expect(result.summary).toMatchObject({
      mode: "split",
      powerAttackPenalty: 2,
      effectiveAfflictionRank: 7,
      targetRanks: [3, 4],
      attacks: [
        {
          targetId: "target-1",
          rank: 3,
          outcome: "hit",
          attackTotal: 15,
          resistance: { difficultyClass: 13, outcome: "failed" },
        },
        {
          targetId: "target-2",
          rank: 4,
          outcome: "hit",
          resistance: { difficultyClass: 14, outcome: "failed" },
        },
      ],
    });
    expect(
      result.encounter.afflictionRecoverySchedule?.pending.map(
        (item) => item.request.difficulty?.value,
      ),
    ).toEqual([13, 14]);
    expect(result.session.participants.actor?.temporaryModifiers).toEqual([]);
    expect(rollD20).toHaveBeenCalledTimes(3);
  });

  it("rejects unavailable Split tradeoff and R+N allocation before rolling", () => {
    const invalidPenaltyRoll = vi.fn();
    expect(() =>
      executeCharacterAfflictionSplit(
        startedEncounter(),
        session(),
        request({ targetRanks: [3, 4], powerAttackPenalty: 5 }),
        invalidPenaltyRoll,
      ),
    ).toThrow(/Power Attack/i);
    expect(invalidPenaltyRoll).not.toHaveBeenCalled();

    const invalidAllocationRoll = vi.fn();
    expect(() =>
      executeCharacterAfflictionSplit(
        startedEncounter(),
        session(),
        request({ targetRanks: [3, 3], powerAttackPenalty: 2 }),
        invalidAllocationRoll,
      ),
    ).toThrow();
    expect(invalidAllocationRoll).not.toHaveBeenCalled();

    const posture = declarePowerAttackManeuver(startedEncounter(), "actor", 2);
    const conflictRoll = vi.fn();
    expect(() =>
      executeCharacterAfflictionSplit(
        posture,
        session(),
        request({ targetRanks: [3, 4], powerAttackPenalty: 0 }),
        conflictRoll,
      ),
    ).toThrow(/Power Attack/i);
    expect(conflictRoll).not.toHaveBeenCalled();
  });

  it("includes the first target's applicable non-Aid temporary attack modifier in the shared check and cap", () => {
    const actorCharacter = character("actor");
    actorCharacter.advantages = [
      { id: "pa", advantageId: "ataque_poderoso", ranks: 1 },
    ];
    const state = applySessionEvent(session(), {
      type: "apply-temporary-modifier",
      modifier: {
        id: "scene:attack:first-target",
        participantId: "actor",
        label: "Bônus de cena",
        value: 1,
        appliesTo: ["ataque"],
        appliesToDescriptors: ["target-1"],
        consumption: "next-applicable-check",
        source: "scene-effect",
      },
    }).state;
    const rollD20 = vi.fn().mockReturnValue(20);

    const result = executeCharacterAfflictionSplit(
      startedEncounter(),
      state,
      request({
        actorCharacter,
        targetRanks: [5, 5],
        powerAttackPenalty: 5,
      }),
      rollD20,
    );

    expect(result.summary).toMatchObject({
      powerAttackPenalty: 5,
      effectiveAfflictionRank: 10,
      targetRanks: [5, 5],
      attacks: [
        { targetId: "target-1", attackTotal: 20 },
        { targetId: "target-2", attackTotal: 20 },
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
      executeCharacterAfflictionSplit(encounter, session(), request(), rollD20),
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
      const basePower = splitAfflictionPower();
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
        executeCharacterAfflictionSplit(
          encounter,
          state,
          request({
            actorCharacter,
            powerId: power.id,
            targetRanks: [3, 3],
            powerAttackPenalty: 1,
          }),
          rollD20,
        ),
      ).toThrow(message);
      expect(rollD20).not.toHaveBeenCalled();
      expect(encounter).toEqual(beforeEncounter);
      expect(state).toEqual(beforeSession);
    },
  );

  it("uses Fighting and Parry for a close-range Split attack", () => {
    const power = closeRangePower(splitAfflictionPower());
    const result = executeCharacterAfflictionSplit(
      startedEncounter(),
      session(),
      request({
        actorCharacter: character("actor", power),
        powerId: power.id,
        targetRanks: [2, 3],
        targetCharacters: {
          "target-1": character("target-1", splitAfflictionPower(), {
            aparar: 15,
            esquiva: 0,
          }),
          "target-2": character("target-2", splitAfflictionPower(), {
            aparar: 0,
            esquiva: 30,
          }),
        },
      }),
      vi.fn().mockReturnValue(12),
    );

    expect(result.summary.attacks).toMatchObject([
      {
        targetId: "target-1",
        attackTotal: 17,
        defenseClass: 30,
        outcome: "miss",
      },
      {
        targetId: "target-2",
        attackTotal: 17,
        defenseClass: 15,
        outcome: "hit",
      },
    ]);
  });

  it("rejects invalid R+N allocation with Aid before rolling or state changes", () => {
    const state = applySessionEvent(session(), {
      type: "apply-temporary-modifier",
      modifier: {
        id: "aid:actor:target-1:invalid-allocation",
        participantId: "actor",
        label: "Aid",
        value: 1,
        appliesTo: ["ataque"],
        appliesToDescriptors: ["target-1"],
        consumption: "next-applicable-check",
        source: "aid",
      },
    }).state;
    const beforeSession = structuredClone(state);
    const encounter = startedEncounter();
    const beforeEncounter = structuredClone(encounter);
    const rollD20 = vi.fn();

    expect(() =>
      executeCharacterAfflictionSplit(
        encounter,
        state,
        request({ targetRanks: [3, 3], powerAttackPenalty: 2 }),
        rollD20,
      ),
    ).toThrow(/rank.*Power Attack/i);
    expect(rollD20).not.toHaveBeenCalled();
    expect(state).toEqual(beforeSession);
    expect(encounter).toEqual(beforeEncounter);
  });

  it("applies the first target's impaired condition once and records shared modifier consumption", () => {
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
    for (const [id, label, source] of [
      ["scene:attack:first-target", "Bônus de cena", "scene-effect"],
      ["aid:actor:target-1:shared", "Aid", "aid"],
    ] as const) {
      state = applySessionEvent(state, {
        type: "apply-temporary-modifier",
        modifier: {
          id,
          participantId: "actor",
          label,
          value: 2,
          appliesTo: ["ataque"],
          appliesToDescriptors: ["target-1"],
          consumption: "next-applicable-check",
          source,
        },
      }).state;
    }
    const result = executeCharacterAfflictionSplit(
      startedEncounter(),
      state,
      request({
        actorCharacter,
        targetRanks: [5, 5],
        powerAttackPenalty: 5,
      }),
      vi.fn().mockReturnValue(20),
    );

    expect(result.summary).toMatchObject({
      powerAttackPenalty: 5,
      effectiveAfflictionRank: 10,
      attacks: [
        { targetId: "target-1", attackTotal: 21 },
        { targetId: "target-2", attackTotal: 21 },
      ],
    });
    expect(
      result.engine.events.flatMap((event) =>
        event.type === "remove-temporary-modifier" ? [event.modifierId] : [],
      ),
    ).toEqual(["scene:attack:first-target", "aid:actor:target-1:shared"]);
  });
});

it.each(["concentracao-aflicao", "duracao-aumentada"])(
  "concentrates on both Split hits for one standard action at each target's original rank (%s)", async (modifierId) => {
  const base = powerWithModifier(modifierId);
  const concentration = modifierId === "duracao-aumentada" ? {
    ...base, effectOptions: { aflicao: { ...base.effectOptions?.aflicao, duration: "concentracao" as const } },
  } : base;
  const targetCharacters = { "target-1": character("target-1"), "target-2": character("target-2") };
  const hitDice = vi.fn().mockReturnValueOnce(18).mockReturnValueOnce(19).mockReturnValueOnce(10);
  const initial = executeCharacterAfflictionSplit(startedEncounter(), session(), request({
    powerId: concentration.id, actorCharacter: character("actor", concentration), targetCharacters,
  }), hitDice);
  expect(hitDice).toHaveBeenCalledTimes(3);
  expect(initial.summary.attacks.map((hit) => hit.resistance?.outcome)).toEqual(["resisted", "failed"]);
  const { getPowerConcentrationAfflictionCommandId } =
    await import("@/modules/power-uses/domain/concentration-affliction-ledger");
  const { manageAfflictionConcentration } = await import("./manage-affliction-concentration");
  const tokens = initial.encounter.concentrationAfflictions ?? [];
  expect(tokens.map(({ effectRank }) => effectRank)).toEqual([2, 3]);
  expect(new Set(tokens.map(getPowerConcentrationAfflictionCommandId)).size).toBe(1);
  const concentrationId = getPowerConcentrationAfflictionCommandId(tokens[0]!);
  let due = initial.encounter;
  for (let step = 0; step < 3; step++) due = applyEncounterEvent(due, { type: "advance-turn" }).state;
  const roller = vi.fn().mockReturnValue(11);
  const input = {
    state: due, session: initial.session, userId: "actor", adminId: "gm", isAdministrator: false,
    event: { type: "manage-affliction-concentration" as const, participantId: "actor",
      concentrationId, mode: "maintain" as const, turnKey: "2:actor" },
    roller,
    loadTargetCharacter: async (id: string) => targetCharacters[id as keyof typeof targetCharacters],
  };
  await expect(manageAfflictionConcentration({ ...input, userId: "target-1" })).rejects.toMatchObject({ status: 403 });
  expect(roller).not.toHaveBeenCalled();
  const changed = { ...input.session, participants: { ...input.session.participants,
    "target-2": { ...input.session.participants["target-2"], absentAbilities: ["PRO" as const] },
  } };
  await expect(manageAfflictionConcentration({ ...input, session: changed })).rejects.toMatchObject({
    status: 409, message: expect.stringMatching(/adjudicação/),
  });
  expect(roller).not.toHaveBeenCalled();
  expect(input.state.actionsByParticipant.actor.standard).toBe(1);
  const maintained = await manageAfflictionConcentration(input);
  expect(roller).toHaveBeenCalledTimes(2);
  expect(maintained.state.actionsByParticipant.actor.standard).toBe(0);
  expect(maintained.session.participants["target-1"].conditions).toEqual([]);
  expect(maintained.session.participants["target-2"].conditions).toHaveLength(1);
  expect(maintained.state.concentrationAfflictions?.map((token) => token.nextMaintenanceTurnKey))
    .toEqual(["3:actor", "3:actor"]);
  await expect(manageAfflictionConcentration({ ...input, ...maintained })).resolves.toMatchObject(maintained);
  expect(roller).toHaveBeenCalledTimes(2);
  const ended = await manageAfflictionConcentration({ ...input, ...maintained, event: { ...input.event, mode: "end" } });
  expect(ended.state.concentrationAfflictions ?? []).toEqual([]);
  expect(ended.session).toBe(maintained.session);
});
