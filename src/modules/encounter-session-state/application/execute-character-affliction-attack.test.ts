import { pruneDeviceAfflictionConcentration } from "./manage-affliction-concentration";
import { adjudicateDeviceLifecycle } from "@/modules/asset-uses/domain/device-lifecycle";
import { projectEncounterPowerOptions } from "./project-encounter-power-options";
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
  createAfflictionRecoverySchedule,
  executePowerAfflictionConcentrationMaintenance,
} from "@/modules/power-uses";
import {
  allocateDynamicArray,
  projectDynamicPowers,
} from "@/modules/power-uses/domain/dynamic-alternate-effects";
import {
  executeCharacterAfflictionAttack,
  listCharacterAfflictionAttackOptions,
  listMountedAfflictionAttackOptions,
} from "./execute-character-affliction-attack";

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

function afflictionPower(overrides: Partial<Power> = {}): Power {
  return {
    id: "stun",
    name: "Pulso Neural",
    rank: 5,
    descriptors: ["mental"],
    modifiers: [],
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

function character(id: string, power = afflictionPower()): CharacterDocument {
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

function session(targetAbsentAbilities: readonly AbilityId[] = []) {
  let state = createSessionState();
  for (const id of ["actor", "target"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
      ...(id === "target" && targetAbsentAbilities.length > 0
        ? { absentAbilities: targetAbsentAbilities }
        : {}),
    }).state;
  }
  return state;
}

describe("character Affliction encounter integration", () => {
  it("excludes a lost Device from options and rejects its power before rolling; restores the same power on recovery", () => {
    const encounter = startedEncounter();
    const actorCharacter = character("actor");
    const power = actorCharacter.powers[0];
    const asset = { id: "glove", kind: "device" as const, pointCost: 5, name: "Luva de pulso", linkedPowerIds: [power.id] };
    const change = (initial: ReturnType<typeof session>, operation: "off-action-loss" | "recover") =>
      adjudicateDeviceLifecycle(initial, [asset], new Set([power.id]), { participantId: "actor", assetId: asset.id, operation });
    const losing = change(session(), "off-action-loss");
    const projected = projectEncounterPowerOptions(encounter, losing, "actor", actorCharacter);
    expect(listCharacterAfflictionAttackOptions(projected)).toEqual([]);
    expect(listCharacterAfflictionAttackOptions(actorCharacter)).toHaveLength(1);
    const roller = vi.fn().mockReturnValue(18);
    const request = {
      actorId: "actor",
      targetId: "target",
      powerId: power.id,
      effectId: "aflicao",
      conditionInstanceIdPrefix: "device-affliction",
      actorCharacter,
      targetCharacter: character("target"),
    };
    expect(() => executeCharacterAfflictionAttack(encounter, losing, request, roller)).toThrow(/Device indisponível/);
    expect(roller).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant.actor.standard).toBe(1);
    const recovered = change(losing, "recover");
    const options = projectEncounterPowerOptions(encounter, recovered, "actor", actorCharacter);
    expect(listCharacterAfflictionAttackOptions(options)[0]?.powerId).toBe(power.id);
    expect(executeCharacterAfflictionAttack(encounter, recovered, request, roller).summary.powerId).toBe(power.id);
  });

  it("lists only ordinary close/ranged Affliction attacks that this UI can complete", () => {
    const supported = afflictionPower();
    const unsupportedModifierIds = [
      "area",
      "teleguiado",
      "efeito-secundario",
      "multiataque",
      "progressiva",
    ] as const;
    const unsupported = unsupportedModifierIds.map((modifierId, index) =>
      afflictionPower({
        id: `unsupported-${index}`,
        modifiers: [
          {
            id: `${modifierId}-1`,
            modifierId,
            modifier: {
              id: modifierId,
              name: modifierId,
              type: "extra",
              costPerRank: modifierId === "progressiva" ? 2 : 1,
              description: "",
            },
          },
        ],
      }),
    );
    const perception = afflictionPower({
      id: "perception",
      effects: [
        {
          ...afflictionPower().effects[0],
          range: "percepcao",
        },
      ],
    });
    const actor = character("actor", supported);
    actor.powers.push(...unsupported, perception);

    expect(listCharacterAfflictionAttackOptions(actor)).toEqual([
      {
        powerId: "stun",
        effectId: "aflicao",
        label: "Pulso Neural",
        rank: 5,
        range: "ranged",
        resistance: "vontade",
      },
    ]);
  });

  it.each([
    [20, false],
    [8, true],
  ])(
    "records a hit as concentration with initial save %s (condition %s)",
    (save, condition) => {
      const modifierId = "concentracao-aflicao";
      const power = afflictionPower({
        modifiers: [
          {
            id: "con1",
            modifierId,
            modifier: {
              id: modifierId,
              name: "Concentration",
              type: "extra",
              costPerRank: 1,
              description: "",
            },
          },
        ],
      });
      const actorCharacter = character("actor", power);
      expect(listCharacterAfflictionAttackOptions(actorCharacter)).toHaveLength(
        1,
      );
      const d20 = vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(save);
      const result = executeCharacterAfflictionAttack(
        startedEncounter(),
        session(),
        {
          actorId: "actor",
          targetId: "target",
          powerId: power.id,
          effectId: "aflicao",
          conditionInstanceIdPrefix: "initial",
          actorCharacter,
          targetCharacter: character("target"),
        },
        d20,
      );
      expect(result.encounter.concentrationAfflictions).toMatchObject([
        { actorId: "actor", nextMaintenanceTurnKey: "2:actor" },
      ]);
      expect(result.session.participants.target.conditions.length > 0).toBe(
        condition,
      );
      expect(d20).toHaveBeenCalledTimes(2);
    },
  );

  it("freezes the dynamically allocated rank of the original Concentration hit", () => {
    const concentration = "concentracao-aflicao";
    const dynamic = "efeito-alternativo-dinamico";
    const base = afflictionPower({
      modifiers: [
        {
          id: "concentration",
          modifierId: concentration,
          modifier: {
            id: concentration,
            name: "Concentration",
            type: "extra",
            costPerRank: 1,
            description: "",
          },
        },
        {
          id: "dynamic",
          modifierId: dynamic,
          modifier: {
            id: dynamic,
            name: "Dynamic",
            type: "extra",
            costPerRank: 2,
            isFlat: true,
            description: "",
          },
        },
      ],
    });
    base.alternatives = [
      afflictionPower({ id: "alternate", modifiers: [base.modifiers[1]] }),
    ];
    const actor = character("actor", base);
    const target = character("target");
    const initial = session();
    const allocate = (
      state: ReturnType<typeof startedEncounter>,
      rank: number,
    ) =>
      allocateDynamicArray(state, initial, "actor", actor.powers, {
        arrayId: base.id,
        encounterVersion: 1,
        entries: [{ powerId: base.id, effectId: "aflicao", rank }],
      });

    const projectedStart = allocate(startedEncounter(), 2);
    const opened = executeCharacterAfflictionAttack(
      projectedStart,
      initial,
      {
        actorId: "actor",
        targetId: "target",
        actorCharacter: projectDynamicPowers(projectedStart, "actor", actor),
        targetCharacter: target,
        powerId: base.id,
        effectId: "aflicao",
        conditionInstanceIdPrefix: "dynamic-concentration",
      },
      vi.fn().mockReturnValueOnce(18).mockReturnValueOnce(20),
    );
    expect(opened.summary.effectiveAfflictionRank).toBe(2);
    expect(opened.summary.resistance?.difficultyClass).toBe(12);
    const next = [1, 2].reduce(
      (state) => applyEncounterEvent(state, { type: "advance-turn" }).state,
      opened.encounter,
    );
    const reallocated = allocate(next, 5);
    expect(
      projectDynamicPowers(reallocated, "actor", actor).powers[0].rank,
    ).toBe(5);
    const frozen = reallocated.concentrationAfflictions?.[0];
    expect(frozen?.effectRank).toBe(2);
    expect(
      executePowerAfflictionConcentrationMaintenance(
        reallocated,
        opened.session,
        frozen!,
        () => 20,
        target,
      ).resistance.request.difficulty.value,
    ).toBe(12);
    const withPriorCondition = applySessionEvent(opened.session, {
      type: "apply-condition",
      condition: {
        id: "already-applied", label: "Tonto", participantId: "target",
        conditionId: "tonto", components: ["dazed"], source: "power:" + base.id + ":effect:aflicao",
      },
    }).state;
    const loss = adjudicateDeviceLifecycle(
      withPriorCondition,
      [{ kind: "device", id: "array-device", name: "Luva de Safira", pointCost: 5, linkedPowerIds: [base.id] }],
      new Set([base.id]),
      { participantId: "actor", assetId: "array-device", operation: "off-action-loss" },
    );
    const ended = pruneDeviceAfflictionConcentration(reallocated, loss);
    expect(ended.concentrationAfflictions ?? []).toHaveLength(0);
    expect(loss.participants.target.conditions.map((condition) => condition.id)).toContain("already-applied");
  });

  it("derives Dexterity, Accurate, Dodge and Will before persisting the selected Affliction stage", () => {
    const power = afflictionPower({
      modifiers: [
        {
          id: "accurate-1",
          modifierId: "acurado",
          modifier: {
            id: "acurado",
            name: "Acurado",
            type: "extra",
            costPerRank: 1,
            isFlat: true,
            description: "",
          },
          options: { rank: 2 },
        },
      ],
    });
    const roll = vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(8);
    const result = executeCharacterAfflictionAttack(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "stun",
        effectId: "aflicao",
        conditionInstanceIdPrefix: "encounter:1:affliction",
        actorCharacter: character("actor", power),
        targetCharacter: character("target"),
      },
      roll,
    );

    expect(result.summary.outcome).toBe("hit");
    expect(result.summary.attackTotal).toBe(20); // d20 12 + DES 4 + Accurate 4
    expect(result.summary.defenseClass).toBe(13); // Dodge 3 + 10
    expect(result.summary.resistance).toMatchObject({
      save: "vontade",
      total: 9, // d20 8 + Awareness 1
      difficultyClass: 15,
      outcome: "failed",
      degree: -2,
    });
    expect(result.summary.appliedStage).toBe(2);
    expect(result.summary.target.conditions).toContain("Atordoado");
    expect(result.session.participants.target.conditions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          conditionId: "atordoado",
          stage: 2,
          source: "power:stun:effect:aflicao",
        }),
      ]),
    );
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.encounter.afflictionRecoverySchedule?.pending).toHaveLength(
      1,
    );
    expect(
      result.encounter.afflictionRecoverySchedule?.pending[0],
    ).toMatchObject({
      id: "affliction-recovery:stun:aflicao:actor:target",
      request: {
        actorId: "actor",
        targetId: "target",
        effectId: "aflicao",
        modifiers: [],
        difficulty: { label: "CD", value: 15, kind: "cd" },
      },
    });
  });

  it("keeps the existing recovery context when a weaker reapplication does not replace the active stage", () => {
    const power = afflictionPower();
    const existingSchedule = createAfflictionRecoverySchedule({
      power,
      actorId: "actor",
      targetId: "target",
      effectId: "aflicao",
      modifiers: [],
      difficulty: { label: "CD", value: 20, kind: "cd" },
    });
    const encounter = applyEncounterEvent(startedEncounter(), {
      type: "enqueue-affliction-recovery-schedules",
      schedules: [existingSchedule],
    }).state;
    const withStageTwo = applySessionEvent(session(), {
      type: "apply-condition",
      condition: {
        id: "existing-stage-two",
        participantId: "target",
        conditionId: "atordoado",
        label: "Atordoado",
        components: ["condition"],
        source: "power:stun:effect:aflicao",
        stage: 2,
      },
    }).state;

    const result = executeCharacterAfflictionAttack(
      encounter,
      withStageTwo,
      {
        actorId: "actor",
        targetId: "target",
        powerId: "stun",
        effectId: "aflicao",
        conditionInstanceIdPrefix: "encounter:weaker-reapplication",
        actorCharacter: character("actor", power),
        targetCharacter: character("target"),
      },
      vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(10),
    );

    expect(result.summary.appliedStage).toBe(1);
    expect(result.session.participants.target.conditions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "existing-stage-two", stage: 2 }),
      ]),
    );
    expect(result.encounter.afflictionRecoverySchedule?.pending).toEqual([
      existingSchedule,
    ]);
  });

  it("does not schedule a resistance save for Instant Recovery Affliction", () => {
    const power = afflictionPower({
      modifiers: [
        {
          id: "instant-recovery-1",
          modifierId: "recuperacao-instantanea",
          modifier: {
            id: "recuperacao-instantanea",
            name: "Recuperação Instantânea",
            type: "falha",
            costPerRank: -1,
            description: "A condição termina automaticamente após uma rodada.",
          },
        },
      ],
    });
    const result = executeCharacterAfflictionAttack(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "stun",
        effectId: "aflicao",
        conditionInstanceIdPrefix: "encounter:instant-recovery:affliction",
        actorCharacter: character("actor", power),
        targetCharacter: character("target"),
      },
      vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(13),
    );

    expect(result.summary.appliedStage).toBe(1);
    expect(result.encounter.afflictionRecoverySchedule?.pending ?? []).toEqual(
      [],
    );
  });

  it("removes an older normal recovery schedule when the same Affliction is reapplied with Instant Recovery", () => {
    const normalPower = afflictionPower();
    const existingSchedule = createAfflictionRecoverySchedule({
      power: normalPower,
      actorId: "actor",
      targetId: "target",
      effectId: "aflicao",
      modifiers: [],
      difficulty: { label: "CD", value: 15, kind: "cd" },
    });
    const encounter = applyEncounterEvent(startedEncounter(), {
      type: "enqueue-affliction-recovery-schedules",
      schedules: [existingSchedule],
    }).state;
    const instantPower = afflictionPower({
      modifiers: [
        {
          id: "instant-recovery-1",
          modifierId: "recuperacao-instantanea",
          modifier: {
            id: "recuperacao-instantanea",
            name: "Recuperação Instantânea",
            type: "falha",
            costPerRank: -1,
            description: "A condição termina automaticamente após uma rodada.",
          },
        },
      ],
    });

    const result = executeCharacterAfflictionAttack(
      encounter,
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "stun",
        effectId: "aflicao",
        conditionInstanceIdPrefix: "encounter:instant-recovery:reapplication",
        actorCharacter: character("actor", instantPower),
        targetCharacter: character("target"),
      },
      vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(13),
    );

    expect(result.summary.appliedStage).toBe(1);
    expect(result.encounter.afflictionRecoverySchedule?.pending ?? []).toEqual(
      [],
    );
  });

  it("does not schedule end-of-turn recovery for third-degree Affliction", () => {
    const result = executeCharacterAfflictionAttack(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "stun",
        effectId: "aflicao",
        conditionInstanceIdPrefix: "encounter:third-degree:affliction",
        actorCharacter: character("actor"),
        targetCharacter: character("target"),
      },
      vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(1),
    );

    expect(result.summary.appliedStage).toBe(3);
    expect(result.encounter.afflictionRecoverySchedule?.pending ?? []).toEqual(
      [],
    );
  });

  it("uses the increased-effect critical option already adopted by encounter Damage", () => {
    const roll = vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(15);
    const result = executeCharacterAfflictionAttack(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "stun",
        effectId: "aflicao",
        conditionInstanceIdPrefix: "encounter:critical:affliction",
        actorCharacter: character("actor"),
        targetCharacter: character("target"),
      },
      roll,
    );

    expect(result.summary.criticalHit).toBe(true);
    expect(result.summary.resistance?.difficultyClass).toBe(20);
    expect(
      result.encounter.afflictionRecoverySchedule?.pending[0]?.request
        .difficulty?.value,
    ).toBe(20);
  });

  it("rejects absent-ability resistance until the engine can apply a degree without inventing one", () => {
    expect(() =>
      executeCharacterAfflictionAttack(
        startedEncounter(),
        session(["PRO"]),
        {
          actorId: "actor",
          targetId: "target",
          powerId: "stun",
          effectId: "aflicao",
          conditionInstanceIdPrefix: "encounter:absent:affliction",
          actorCharacter: character("actor"),
          targetCharacter: character("target"),
        },
        vi.fn(),
      ),
    ).toThrow(/absent ability/i);
  });

  it("does not roll resistance or apply a condition when the attack misses", () => {
    const roll = vi.fn().mockReturnValueOnce(1);
    const result = executeCharacterAfflictionAttack(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "stun",
        effectId: "aflicao",
        conditionInstanceIdPrefix: "encounter:1:affliction",
        actorCharacter: character("actor"),
        targetCharacter: character("target"),
      },
      roll,
    );

    expect(result.summary.outcome).toBe("miss");
    expect(result.summary.resistance).toBeUndefined();
    expect(result.summary.appliedStage).toBeNull();
    expect(result.session.participants.target.conditions).toEqual([]);
    expect(roll).toHaveBeenCalledTimes(1);
  });

  it("applies Power Attack to the direct Affliction attack and resistance", () => {
    const roll = vi.fn().mockReturnValueOnce(11).mockReturnValueOnce(8);
    const result = executeCharacterAfflictionAttack(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "stun",
        effectId: "aflicao",
        conditionInstanceIdPrefix: "encounter:power-attack-affliction",
        powerAttackPenalty: 2,
        actorCharacter: character("actor"),
        targetCharacter: character("target"),
      },
      roll,
    );

    expect(result.summary).toMatchObject({
      powerAttackPenalty: 2,
      effectiveAfflictionRank: 7,
      attackTotal: 13,
      defenseClass: 13,
      resistance: {
        total: 9,
        difficultyClass: 17,
        outcome: "failed",
        degree: -2,
      },
      appliedStage: 2,
    });
    expect(result.session.participants.target.conditions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ conditionId: "atordoado", stage: 2 }),
      ]),
    );
    expect(
      result.encounter.afflictionRecoverySchedule?.pending[0]?.request
        .difficulty?.value,
    ).toBe(17);
    expect(result.encounter.participants.actor.powerAttackManeuver).toEqual({
      penalty: 2,
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(roll).toHaveBeenCalledTimes(2);
  });

  it("reuses a locked posture and rejects reset before rolling", () => {
    const encounter = declarePowerAttackManeuver(
      startedEncounter(),
      "actor",
      2,
    );
    const state = session();
    const request = {
      actorId: "actor",
      targetId: "target",
      powerId: "stun",
      effectId: "aflicao",
      conditionInstanceIdPrefix: "encounter:power-attack-affliction-reuse",
      actorCharacter: character("actor"),
      targetCharacter: character("target"),
    };
    const roll = vi.fn().mockReturnValueOnce(11).mockReturnValueOnce(8);
    const result = executeCharacterAfflictionAttack(
      encounter,
      state,
      request,
      roll,
    );

    expect(result.summary).toMatchObject({
      powerAttackPenalty: 2,
      effectiveAfflictionRank: 7,
      resistance: { difficultyClass: 17 },
    });
    roll.mockClear();
    expect(() =>
      executeCharacterAfflictionAttack(
        encounter,
        state,
        { ...request, powerAttackPenalty: 0 },
        roll,
      ),
    ).toThrow(/Power Attack/);
    expect(roll).not.toHaveBeenCalled();
  });

  it.each([
    { penalty: 3, rank: 5, dexterity: 4 },
    { penalty: 2, rank: 1, dexterity: 4 },
    { penalty: 2, rank: 5, dexterity: 1 },
  ])(
    "rejects unavailable Power Attack tradeoffs before rolling: $penalty/$rank/$dexterity",
    ({ penalty, rank, dexterity }) => {
      const actor = character("actor", afflictionPower({ rank }));
      actor.attributes = actor.attributes.map((attribute) => ({
        ...attribute,
        value: attribute.id === "DES" ? dexterity : attribute.value,
      }));
      const roll = vi.fn();
      expect(() =>
        executeCharacterAfflictionAttack(
          startedEncounter(),
          session(),
          {
            actorId: "actor",
            targetId: "target",
            powerId: "stun",
            effectId: "aflicao",
            conditionInstanceIdPrefix:
              "encounter:power-attack-affliction-limit",
            powerAttackPenalty: penalty,
            actorCharacter: actor,
            targetCharacter: character("target"),
          },
          roll,
        ),
      ).toThrow(/Power Attack/);
      expect(roll).not.toHaveBeenCalled();
    },
  );

  it("allows the advantage maximum of five on the direct Affliction", () => {
    const actor = character("actor");
    actor.attributes = actor.attributes.map((attribute) => ({
      ...attribute,
      value: attribute.id === "DES" ? 5 : attribute.value,
    }));
    actor.advantages = [{ id: "pa", advantageId: "ataque_poderoso", ranks: 1 }];
    const result = executeCharacterAfflictionAttack(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "stun",
        effectId: "aflicao",
        conditionInstanceIdPrefix: "encounter:power-attack-affliction-max",
        powerAttackPenalty: 5,
        actorCharacter: actor,
        targetCharacter: character("target"),
      },
      vi.fn().mockReturnValueOnce(18).mockReturnValueOnce(1),
    );
    expect(result.summary).toMatchObject({
      powerAttackPenalty: 5,
      effectiveAfflictionRank: 10,
      attackTotal: 18,
      resistance: { difficultyClass: 20 },
    });
  });

  it("caps Power Attack using session attack conditions before drawing dice", () => {
    const actor = character("actor");
    actor.attributes = actor.attributes.map((attribute) => ({
      ...attribute,
      value: attribute.id === "DES" ? 2 : attribute.value,
    }));
    const state = applySessionEvent(session(), {
      type: "apply-condition",
      condition: {
        id: "actor-impaired",
        participantId: "actor",
        conditionId: "impaired",
        label: "Impaired",
        components: ["check"],
      },
    }).state;
    const encounter = startedEncounter();
    const before = structuredClone({ encounter, state, actor });
    const roll = vi.fn().mockReturnValue(12);

    expect(() =>
      executeCharacterAfflictionAttack(
        encounter,
        state,
        {
          actorId: "actor",
          targetId: "target",
          powerId: "stun",
          effectId: "aflicao",
          conditionInstanceIdPrefix:
            "encounter:power-attack-affliction-impaired",
          powerAttackPenalty: 1,
          actorCharacter: actor,
          targetCharacter: character("target"),
        },
        roll,
      ),
    ).toThrow(/Power Attack/);
    expect(roll).not.toHaveBeenCalled();
    expect({ encounter, state, actor }).toEqual(before);
  });

  it("rejects a tradeoff unavailable after Dexterity is weakened", () => {
    const state = applySessionEvent(session(), {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "actor-weakened-dexterity",
        participantId: "actor",
        traitId: "DES",
        points: 8,
        maximum: 8,
      },
    }).state;
    const roll = vi.fn().mockReturnValue(12);
    expect(() =>
      executeCharacterAfflictionAttack(
        startedEncounter(),
        state,
        {
          actorId: "actor",
          targetId: "target",
          powerId: "stun",
          effectId: "aflicao",
          conditionInstanceIdPrefix:
            "encounter:power-attack-affliction-weakened",
          powerAttackPenalty: 1,
          actorCharacter: character("actor"),
          targetCharacter: character("target"),
        },
        roll,
      ),
    ).toThrow(/Power Attack/);
    expect(roll).not.toHaveBeenCalled();
  });

  it("counts target-scoped Aid in the cap without applying its bonus twice", () => {
    const actor = character("actor");
    actor.attributes = actor.attributes.map((attribute) => ({
      ...attribute,
      value: attribute.id === "DES" ? 0 : attribute.value,
    }));
    const state = applySessionEvent(session(), {
      type: "apply-temporary-modifier",
      modifier: {
        id: "aid:actor:target:1",
        participantId: "actor",
        label: "Auxílio",
        value: 2,
        appliesTo: ["ataque"],
        appliesToDescriptors: ["target"],
        consumption: "next-applicable-check",
        source: "aid",
      },
    }).state;
    const roll = vi.fn().mockReturnValueOnce(14).mockReturnValueOnce(8);
    const result = executeCharacterAfflictionAttack(
      startedEncounter(),
      state,
      {
        actorId: "actor",
        targetId: "target",
        powerId: "stun",
        effectId: "aflicao",
        conditionInstanceIdPrefix: "encounter:power-attack-affliction-aid",
        powerAttackPenalty: 2,
        actorCharacter: actor,
        targetCharacter: character("target"),
      },
      roll,
    );
    expect(result.summary).toMatchObject({
      attackTotal: 14,
      powerAttackPenalty: 2,
      resistance: { difficultyClass: 17 },
    });
    expect(result.session.participants.actor.temporaryModifiers).toEqual([]);
    expect(state.participants.actor.temporaryModifiers).toHaveLength(1);
    expect(roll).toHaveBeenCalledTimes(2);
  });

  it.each([undefined, 0, 2])(
    "persists consumed Aid even on a direct Affliction miss: %s",
    (penalty) => {
      const state = applySessionEvent(session(), {
        type: "apply-temporary-modifier",
        modifier: {
          id: "aid:actor:target:miss",
          participantId: "actor",
          label: "Auxílio",
          value: 2,
          appliesTo: ["ataque"],
          appliesToDescriptors: ["target"],
          consumption: "next-applicable-check",
          source: "aid",
        },
      }).state;
      const roll = vi.fn().mockReturnValueOnce(1);
      const result = executeCharacterAfflictionAttack(
        startedEncounter(),
        state,
        {
          actorId: "actor",
          targetId: "target",
          powerId: "stun",
          effectId: "aflicao",
          conditionInstanceIdPrefix:
            "encounter:power-attack-affliction-aid-miss",
          ...(penalty === undefined ? {} : { powerAttackPenalty: penalty }),
          actorCharacter: character("actor"),
          targetCharacter: character("target"),
        },
        roll,
      );
      expect(result.summary.outcome).toBe("miss");
      expect(result.session.participants.actor.temporaryModifiers).toEqual([]);
      expect(state.participants.actor.temporaryModifiers).toHaveLength(1);
      expect(result.session.participants.target.conditions).toEqual([]);
      expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
      expect(roll).toHaveBeenCalledTimes(1);
    },
  );

  it("expires the posture at the next actor turn without lowering frozen recovery DC", () => {
    const result = executeCharacterAfflictionAttack(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "stun",
        effectId: "aflicao",
        conditionInstanceIdPrefix: "encounter:power-attack-affliction-expiry",
        powerAttackPenalty: 2,
        actorCharacter: character("actor"),
        targetCharacter: character("target"),
      },
      vi.fn().mockReturnValueOnce(11).mockReturnValueOnce(8),
    );
    const targetTurn = applyEncounterEvent(result.encounter, {
      type: "advance-turn",
    }).state;
    expect(targetTurn.participants.actor.powerAttackManeuver).toEqual({
      penalty: 2,
    });
    const nextActorTurn = applyEncounterEvent(targetTurn, {
      type: "advance-turn",
    }).state;
    expect(nextActorTurn.activeParticipantId).toBe("actor");
    expect(
      nextActorTurn.participants.actor.powerAttackManeuver,
    ).toBeUndefined();
    expect(
      nextActorTurn.afflictionRecoverySchedule?.pending[0]?.request.difficulty
        ?.value,
    ).toBe(17);
  });

  it.each([undefined, 0])(
    "preserves ordinary Affliction with an omitted/zero tradeoff: %s",
    (penalty) => {
      const result = executeCharacterAfflictionAttack(
        startedEncounter(),
        session(),
        {
          actorId: "actor",
          targetId: "target",
          powerId: "stun",
          effectId: "aflicao",
          conditionInstanceIdPrefix: "encounter:power-attack-affliction-legacy",
          ...(penalty === undefined ? {} : { powerAttackPenalty: penalty }),
          actorCharacter: character("actor"),
          targetCharacter: character("target"),
        },
        vi.fn().mockReturnValueOnce(11).mockReturnValueOnce(8),
      );
      expect(result.summary).toMatchObject({
        attackTotal: 15,
        powerAttackPenalty: 0,
        effectiveAfflictionRank: 5,
        resistance: { difficultyClass: 15 },
        appliedStage: 2,
      });
      expect(
        result.encounter.participants.actor.powerAttackManeuver,
      ).toBeUndefined();
    },
  );

  it("keeps the Power Attack posture on an Affliction miss", () => {
    const roll = vi.fn().mockReturnValueOnce(1);
    const result = executeCharacterAfflictionAttack(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "stun",
        effectId: "aflicao",
        conditionInstanceIdPrefix: "encounter:power-attack-affliction-miss",
        powerAttackPenalty: 2,
        actorCharacter: character("actor"),
        targetCharacter: character("target"),
      },
      roll,
    );
    expect(result.summary).toMatchObject({
      outcome: "miss",
      powerAttackPenalty: 2,
      effectiveAfflictionRank: 7,
    });
    expect(result.summary.resistance).toBeUndefined();
    expect(result.encounter.participants.actor.powerAttackManeuver).toEqual({
      penalty: 2,
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.session.participants.target.conditions).toEqual([]);
    expect(roll).toHaveBeenCalledTimes(1);
  });
});

describe("mounted vehicle Affliction", () => {
  const profile = {
    kind: "vehicle",
    size: "medium",
    defense: 0,
    toughness: 5,
    strength: 0,
    speed: [{ mode: "ground", effectId: "speed", rank: 1 }],
    mountedAfflictionRank: 4,
  } as const;
  function setup(pointCost = 5) {
    const state = startedEncounter();
    const encounter = {
      ...state,
      participants: {
        ...state.participants,
        actor: {
          ...state.participants.actor,
          vehicleAssetId: "car",
          vehicleProfile: profile,
          position: { x: 0, y: 0 },
        },
        target: { ...state.participants.target, position: { x: 5, y: 0 } },
      },
    };
    const ownVehicle = {
      id: "car",
      kind: "equipment" as const,
      name: "Carro",
      pointCost,
      profile,
    };
    const initialized = applySessionEvent(session(), {
      type: "register-participant",
      participantId: "actor",
      kind: "character",
      equipmentAssets: [ownVehicle],
    }).state;
    const actor: CharacterDocument = {
      ...character("actor"),
      assets: [ownVehicle],
      powers: [],
      advantages: [{ id: "equipment", advantageId: "equipamento", ranks: 1 }],
    };
    const request = {
      actorId: "actor",
      targetId: "target",
      powerId: "mounted-affliction:car",
      effectId: "aflicao",
      mountedVehicleAssetId: "car",
      actorCharacter: actor,
      targetCharacter: character("target"),
      conditionInstanceIdPrefix: "mounted-test",
    };
    return { encounter, initialized, actor, request };
  }

  it("offers a paid frozen mounted option independently from personal powers", () => {
    const { encounter, initialized, actor } = setup();
    expect(listCharacterAfflictionAttackOptions(actor)).toEqual([]);
    expect(
      listMountedAfflictionAttackOptions(
        encounter,
        initialized,
        "actor",
        actor,
      ),
    ).toMatchObject([
      {
        mountedVehicleAssetId: "car",
        powerId: "mounted-affliction:car",
        effectId: "aflicao",
        rank: 4,
        range: "close",
        resistance: "fortitude",
      },
    ]);
    expect(() => setup(4)).toThrow(/custo suficiente/);
    const overspent = { ...actor, advantages: [] };
    expect(
      listMountedAfflictionAttackOptions(
        encounter,
        initialized,
        "actor",
        overspent,
      ),
    ).toEqual([]);
  });

  it("rejects an absent mounted asset, an invalid effect and an out-of-reach target before rolling", () => {
    const { encounter, initialized, request } = setup();
    const roll = vi.fn(() => 15);
    expect(() =>
      executeCharacterAfflictionAttack(
        encounter,
        initialized,
        { ...request, mountedVehicleAssetId: "other" },
        roll,
      ),
    ).toThrow(/custeada/);
    expect(() =>
      executeCharacterAfflictionAttack(
        encounter,
        initialized,
        { ...request, effectId: "dano" },
        roll,
      ),
    ).toThrow();
    const distant = {
      ...encounter,
      participants: {
        ...encounter.participants,
        target: { ...encounter.participants.target, position: { x: 6, y: 0 } },
      },
    };
    expect(() =>
      executeCharacterAfflictionAttack(distant, initialized, request, roll),
    ).toThrow(/alcance/);
    expect(roll).not.toHaveBeenCalled();
  });

  it.each([
    ["complete", "none"],
    ["none", "unknown-location"],
  ] as const)("honors the mounted visibility veto (%s / %s) before rolling", (cover, concealment) => {
    const { encounter, initialized, request } = setup();
    const judged = applyEncounterEvent(encounter, {
      type: "set-direct-attack-visibility", attackerId: "actor", targetId: "target",
      cover, concealment, expectedVersion: 1,
    }).state;
    const originalEncounter = structuredClone(judged);
    const originalSession = structuredClone(initialized);
    const roll = vi.fn(() => 20);
    expect(() => executeCharacterAfflictionAttack(judged, initialized, request, roll))
      .toThrow(/não está disponível/);
    expect(roll).not.toHaveBeenCalled();
    expect(judged).toEqual(originalEncounter);
    expect(initialized).toEqual(originalSession);
  });

  it.each([
    ["partial", "none", -2],
    ["heavy", "known-location", -10],
  ] as const)("retains mounted attack penalties (%s / %s) without changing resistance", (cover, concealment, penalty) => {
    const { encounter, initialized, request } = setup();
    // A personal advantage must not cancel the equipment's visibility penalty.
    request.actorCharacter.advantages.push({
      id: "precise", advantageId: "ataque_preciso", ranks: 2,
      preciseAttackFocuses: ["close-cover", "close-concealment"],
    });
    const judged = applyEncounterEvent(encounter, {
      type: "set-direct-attack-visibility", attackerId: "actor", targetId: "target",
      cover, concealment, expectedVersion: 1,
    }).state;
    const baseline = executeCharacterAfflictionAttack(encounter, initialized, request, () => 20);
    const result = executeCharacterAfflictionAttack(judged, initialized, request, () => 20);
    expect(result.summary.attackTotal).toBe(baseline.summary.attackTotal! + penalty);
    expect(result.summary.resistance).toBeDefined();
    expect(result.summary.resistance).toEqual(baseline.summary.resistance);
  });

  it("resolves a miss, a Fortitude save, and a failed save without changing actor, sheet, or initiative", () => {
    const { encounter, initialized, actor, request } = setup();
    const original = structuredClone(actor);
    const miss = executeCharacterAfflictionAttack(
      encounter,
      initialized,
      request,
      () => 1,
    );
    expect(miss.summary).toMatchObject({ outcome: "miss", appliedStage: null });
    const resisted = executeCharacterAfflictionAttack(
      encounter,
      initialized,
      request,
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(20),
    );
    expect(resisted.summary).toMatchObject({
      resistance: {
        save: "fortitude",
        outcome: "resisted",
        difficultyClass: 14,
      },
    });
    const failed = executeCharacterAfflictionAttack(
      encounter,
      initialized,
      request,
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(1),
    );
    expect(failed.summary).toMatchObject({
      resistance: { save: "fortitude", outcome: "failed" },
    });
    expect(failed.summary.appliedStage).not.toBeNull();
    expect(failed.encounter.initiativeOrder).toEqual(encounter.initiativeOrder);
    expect(Object.keys(failed.encounter.participants)).toEqual([
      "actor",
      "target",
    ]);
    expect(failed.session.participants.actor).toEqual(
      initialized.participants.actor,
    );
    expect(actor).toEqual(original);
  });
});

it("consumes maintained Aim in a direct affliction attack without modifying resistance", () => {
  const initial = startedEncounter();
  const positioned = {
    ...initial,
    participants: {
      actor: { ...initial.participants.actor, position: { x: 0, y: 0 } },
      target: { ...initial.participants.target, position: { x: 3, y: 4 } },
    },
  };
  let aiming = applyEncounterEvent(positioned, {
    type: "begin-aim",
    participantId: "actor",
  }).state;
  aiming = applyEncounterEvent(aiming, { type: "advance-turn" }).state;
  aiming = applyEncounterEvent(aiming, { type: "advance-turn" }).state;
  aiming = applyEncounterEvent(aiming, {
    type: "maintain-aim",
    participantId: "actor",
  }).state;
  const request = {
    actorId: "actor",
    targetId: "target",
    powerId: "stun",
    effectId: "aflicao",
    conditionInstanceIdPrefix: "aim:affliction",
    actorCharacter: character("actor"),
    targetCharacter: character("target"),
  };
  const baseline = executeCharacterAfflictionAttack(
    positioned,
    session(),
    request,
    () => 15,
  );
  const result = executeCharacterAfflictionAttack(
    aiming,
    session(),
    request,
    () => 15,
  );
  expect(result.summary.attackTotal).toBe(baseline.summary.attackTotal + 5);
  expect(result.summary.resistance).toBeDefined();
  expect(result.summary.resistance).toEqual(baseline.summary.resistance);
  expect(result.encounter.participants.actor.aimManeuver).toBeUndefined();
});

describe("mapped affliction range", () => {
  it("distinguishes missing geometry, adds a medium band once known, and rejects a distant target before rolling", () => {
    const original = afflictionPower();
    const power: Power = { ...original, effects: original.effects.map((effect) => ({ ...effect, range: "distancia" })) };
    const actorCharacter = character("actor", power);
    const targetCharacter = character("target");
    const prepare = (targetX: number) => {
      const positioned = applyEncounterEvent(startedEncounter(), {
        type: "set-position", participantId: "actor", position: { x: 0, y: 0 },
      }).state;
      return applyEncounterEvent(positioned, {
        type: "set-position", participantId: "target", position: { x: targetX, y: 0 },
      }).state;
    };
    const input = { actorId: "actor", targetId: "target", powerId: power.id, effectId: "aflicao", actorCharacter, targetCharacter, conditionInstanceIdPrefix: "mapped-affliction" };
    const unmapped = executeCharacterAfflictionAttack(startedEncounter(), session(), input, () => 15);
    expect(unmapped.summary.spatialAssessment).toBe("awaiting-map");
    const mid = executeCharacterAfflictionAttack(prepare(power.rank * 30), session(), input, () => 15);
    expect(mid.summary.spatialAssessment).toBe("verified");
    expect(mid.summary.attackTotal).toBe(unmapped.summary.attackTotal - 2);
    const die = vi.fn(() => 20);
    expect(() => executeCharacterAfflictionAttack(prepare(power.rank * 101), session(), input, die)).toThrow(/fora de alcance/);
    expect(die).not.toHaveBeenCalled();
  });
});

describe("typed Affliction circumstances (Deluxe pp. 135–136)", () => {
  const fearless = { id: "fearless", advantageId: "impassivel", ranks: 1 };
  const memory = { id: "memory", advantageId: "memoria_eidetica", ranks: 1 };

  function attack(
    nature: "fear" | "memory-alteration" | undefined,
    advantages: CharacterDocument["advantages"],
    roll: () => number,
  ) {
    const base = afflictionPower({ name: "Nome livre: medo e apagar memória", descriptors: ["medo", "memory-alteration"] });
    const power = nature === undefined ? base : {
      ...base,
      effectOptions: { aflicao: { ...base.effectOptions?.aflicao, aflicaoContextualNature: nature } },
    };
    return executeCharacterAfflictionAttack(startedEncounter(), session(), {
      actorId: "actor", targetId: "target", powerId: power.id, effectId: "aflicao",
      conditionInstanceIdPrefix: "context-advantage",
      actorCharacter: character("actor", power), targetCharacter: { ...character("target"), advantages },
    }, roll);
  }

  it("blocks a typed fear effect on hit without rolling resistance or suppressing the attack action", () => {
    const roll = vi.fn(() => 20);
    const result = attack("fear", [fearless], roll);
    expect(result.summary).toMatchObject({ outcome: "hit", immuneBy: "fearless", appliedStage: null });
    expect(result.summary.resistance).toBeUndefined();
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.session.participants.target.conditions).toEqual([]);
    expect(result.encounter.afflictionRecoverySchedule?.pending ?? []).toEqual([]);
    expect(roll).toHaveBeenCalledTimes(1);
  });

  it("does not infer a qualifier from free-text descriptors and only grants +5 to a memory resistance", () => {
    const roll = () => vi.fn().mockReturnValueOnce(17).mockReturnValueOnce(10);
    const untyped = attack(undefined, [fearless, memory], roll());
    expect(untyped.summary.resistance).toMatchObject({ outcome: "failed", total: 11 });
    expect(untyped.summary.immuneBy).toBeUndefined();
    const result = attack("memory-alteration", [fearless, memory], roll());
    expect(result.summary.resistance).toMatchObject({ outcome: "resisted", total: 16 });
    expect(result.summary.immuneBy).toBeUndefined();
    const withoutAdvantage = attack("fear", [memory], roll());
    expect(withoutAdvantage.summary.resistance).toMatchObject({ outcome: "failed", total: 11 });
  });
});

it("reverses only the original actor's live Affliction and its exact recovery schedule", async () => {
  const { reverseAffliction, listReversibleAfflictions } = await import("./reverse-affliction");
  const power = afflictionPower({ modifiers: [{
    id: "reverse", modifierId: "reversivel", modifier: {
      id: "reversivel", name: "Reversível", description: "", type: "extra", costPerRank: 1, isFlat: true,
    },
  }] });
  const actorCharacter = character("actor", power);
  let encounter = applyEncounterEvent(startedEncounter(), { type: "set-position", participantId: "actor", position: { x: 0, y: 0 } }).state;
  encounter = applyEncounterEvent(encounter, { type: "set-position", participantId: "target", position: { x: 5, y: 0 } }).state;
  const ready = applySessionEvent(session(), { type: "apply-condition", condition: {
    id: "independent", participantId: "target", conditionId: "vulnerable", label: "Outra fonte", components: ["defense"],
  } }).state;
  const hit = executeCharacterAfflictionAttack(encounter, ready, {
    actorId: "actor", targetId: "target", powerId: power.id, effectId: "aflicao",
    conditionInstanceIdPrefix: "exact-test", actorCharacter, targetCharacter: character("target"),
  }, vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(12));
  expect(hit.encounter.reversibleAfflictions?.[0]?.conditionIds).toHaveLength(1);
  expect(hit.encounter.afflictionRecoverySchedule?.pending).toHaveLength(1);
  expect(listReversibleAfflictions(hit.encounter, hit.session, "actor", actorCharacter)[0]?.available).toBe(true);
  expect(() => reverseAffliction(hit.encounter, hit.session, "actor", { ...actorCharacter, userId: "other" }, {
    powerId: power.id, targetId: "target",
  })).toThrow(/autor/);
  const remote = applyEncounterEvent(hit.encounter, { type: "set-position", participantId: "target", position: { x: 999, y: 0 } }).state;
  expect(() => reverseAffliction(remote, hit.session, "actor", actorCharacter, {
    powerId: power.id, targetId: "target",
  })).toThrow(/alcance/);
  const result = reverseAffliction(hit.encounter, hit.session, "actor", actorCharacter, { powerId: power.id, targetId: "target" });
  expect(result.removed).toBe(1);
  expect(result.session.participants.target.conditions.map(({ id }) => id)).toEqual(["independent"]);
  expect(result.encounter.afflictionRecoverySchedule?.pending).toEqual([]);
  expect(result.encounter.actionsByParticipant.actor).toEqual(hit.encounter.actionsByParticipant.actor);
  expect(() => reverseAffliction(result.encounter, result.session, "actor", actorCharacter, {
    powerId: power.id, targetId: "target",
  })).toThrow(/já não/);
});

it("keeps all live receipt IDs after a new application without stacking the normal stage", async () => {
  const { reverseAffliction } = await import("./reverse-affliction");
  const power = afflictionPower({ modifiers: [{
    id: "reverse", modifierId: "reversivel", modifier: {
      id: "reversivel", name: "Reversível", description: "", type: "extra", costPerRank: 1, isFlat: true,
    },
  }] });
  const actorCharacter = character("actor", power);
  let encounter = applyEncounterEvent(startedEncounter(), { type: "set-position", participantId: "actor", position: { x: 0, y: 0 } }).state;
  encounter = applyEncounterEvent(encounter, { type: "set-position", participantId: "target", position: { x: 5, y: 0 } }).state;
  const setup = (id: string, source: string) => ({
    type: "apply-condition" as const, condition: {
      id, source, participantId: "target", conditionId: "vulnerable", label: id, components: ["defense"],
    },
  });
  // Some persisted instances can outlive a source label change. Trust the exact
  // recorded ownership, not the current effect's label or an arbitrary new ID.
  const oldSession = [setup("earlier", "persisted-affliction"), setup("other", "other-source")]
    .reduce((current, event) => applySessionEvent(current, event).state, session());
  const unrelatedSchedule = createAfflictionRecoverySchedule({
    power: afflictionPower({ id: "other-source" }), actorId: "actor", targetId: "target", effectId: "aflicao", modifiers: [],
  });
  encounter = applyEncounterEvent(encounter, {
    type: "enqueue-affliction-recovery-schedules", schedules: [unrelatedSchedule],
  }).state;
  encounter = { ...encounter, reversibleAfflictions: [
    { actorId: "actor", targetId: "target", powerId: power.id, conditionIds: ["earlier", "expired"] },
    { actorId: "actor", targetId: "target", powerId: "other-source", conditionIds: ["other"] },
  ] };
  const attack = (state: typeof encounter, stateOfSession: typeof oldSession, prefix: string, resistance: number) =>
    executeCharacterAfflictionAttack(state, stateOfSession, {
      actorId: "actor", targetId: "target", powerId: power.id, effectId: "aflicao",
      conditionInstanceIdPrefix: prefix, actorCharacter, targetCharacter: character("target"),
    }, vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(resistance));
  const first = attack(encounter, oldSession, "new-use", 12);
  const firstId = first.encounter.reversibleAfflictions?.find(({ powerId }) => powerId === power.id)?.conditionIds
    .find((id) => id !== "earlier");
  expect(firstId).toBeDefined();
  expect(first.encounter.reversibleAfflictions?.find(({ powerId }) => powerId === power.id)?.conditionIds)
    .toEqual(expect.arrayContaining([firstId, "earlier"]));
  const nextTurn = { ...first.encounter, actionsByParticipant: {
    ...first.encounter.actionsByParticipant, actor: encounter.actionsByParticipant.actor,
  } };
  const second = attack(nextTurn, first.session, "stronger-use", 7);
  const ownedIds = second.encounter.reversibleAfflictions?.find(({ powerId }) => powerId === power.id)?.conditionIds;
  expect(ownedIds).toHaveLength(2);
  expect(ownedIds).toContain("earlier");
  expect(ownedIds).not.toContain("expired");
  expect(ownedIds).not.toContain(firstId);
  const request = { powerId: power.id, targetId: "target" };
  const result = reverseAffliction(second.encounter, second.session, "actor", actorCharacter, request);
  expect(result.removed).toBe(2);
  expect(result.session.participants.target.conditions.map(({ id }) => id)).toEqual(["other"]);
  expect(result.encounter.afflictionRecoverySchedule?.pending).toEqual([unrelatedSchedule]);
  expect(result.encounter.actionsByParticipant.actor).toEqual(second.encounter.actionsByParticipant.actor);
  expect(() => reverseAffliction(result.encounter, result.session, "actor", actorCharacter, request)).toThrow(/já não/);
});
