import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import {
  applySessionEvent,
  createSessionState,
  type AbilityId,
} from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import { createAfflictionRecoverySchedule } from "@/modules/power-uses";
import {
  executeCharacterAfflictionAttack,
  listCharacterAfflictionAttackOptions,
} from "./execute-character-affliction-attack";

const attributes = [
  ["FOR", 1], ["VIG", 2], ["AGI", 3], ["DES", 4],
  ["LUT", 5], ["INT", 0], ["PRO", 1], ["PRE", 0],
].map(([id, value]) => ({
  id: String(id), name: String(id), abbreviation: String(id), color: "",
  value: Number(value), type: "attribute" as const,
}));

function afflictionPower(overrides: Partial<Power> = {}): Power {
  return {
    id: "stun",
    name: "Pulso Neural",
    rank: 5,
    descriptors: ["mental"],
    modifiers: [],
    effects: [{
      id: "aflicao", name: "Aflição", baseCost: 1, description: "",
      category: "ataque", action: "padrao", range: "distancia",
      duration: "instantaneo",
    }],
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
    id: `char-${id}`, userId: id, createdAt: new Date(0), updatedAt: new Date(0),
    version: 1, identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes: structuredClone(attributes), skills: [], powers: [power], advantages: [],
    status: { powerLevel: 10, extraPoints: 0 },
    defenses: { aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0 },
    customDescriptors: [],
  };
}

function startedEncounter() {
  let state = createEncounterState("encounter");
  for (const [id, initiative] of [["actor", 20], ["target", 10]] as const) {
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
  it("lists only ordinary close/ranged Affliction attacks that this UI can complete", () => {
    const supported = afflictionPower();
    const unsupportedModifierIds = [
      "area",
      "teleguiado",
      "efeito-secundario",
      "multiataque",
      "progressiva",
      "concentracao-aflicao",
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

  it("derives Dexterity, Accurate, Dodge and Will before persisting the selected Affliction stage", () => {
    const power = afflictionPower({
      modifiers: [{
        id: "accurate-1", modifierId: "acurado",
        modifier: { id: "acurado", name: "Acurado", type: "extra", costPerRank: 1, isFlat: true, description: "" },
        options: { rank: 2 },
      }],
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
    expect(result.encounter.afflictionRecoverySchedule?.pending).toHaveLength(1);
    expect(result.encounter.afflictionRecoverySchedule?.pending[0]).toMatchObject({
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
});
