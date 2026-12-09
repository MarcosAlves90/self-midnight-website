import { setEncounterSecondChanceApproval } from "@/modules/encounter-state/domain/second-chance-approvals";
import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import {
  applySessionEvent,
  createSessionState,
  type AbilityId,
  type WeakenedTrait,
} from "../../session-state";
import type { ModifierInstance, Power } from "../../powers";
import {
  executePowerMultiattackWithWeaken,
  executePowerMultiattackWithWeakenOutcome,
  type PowerMultiattackWeakenRequest,
} from "./execute-power-attack-multiattack-weaken";
import {
  executeHomingMultiTargetPowerAttackWithWeaken,
  executeHomingMultiTargetPowerAttackWithWeakenOutcome,
  type PowerHomingMultiTargetWeakenRequest,
} from "./execute-power-attack-homing-multi-target-weaken";

const power: Power = {
  id: "multiattack-weaken-power-1",
  name: "Dreno múltiplo",
  effects: [
    {
      id: "enfraquecer",
      name: "Enfraquecer",
      baseCost: 1,
      description: "Reduz uma característica",
      category: "ataque",
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
    },
  ],
  rank: 5,
  descriptors: [],
  modifiers: [
    {
      id: "multiattack-weaken-1",
      modifierId: "multiataque",
      modifier: {
        id: "multiataque",
        name: "Multiataque",
        type: "extra",
        costPerRank: 1,
        description: "Atinge múltiplos alvos.",
      },
    } satisfies ModifierInstance,
  ],
};

const homingPower: Power = {
  ...power,
  id: "multiattack-homing-weaken-power-1",
  name: "Dreno múltiplo teleguiado",
  effects: [{ ...power.effects[0], range: "distancia" }],
  modifiers: [
    ...power.modifiers,
    {
      id: "homing-weaken-1",
      modifierId: "teleguiado",
      modifier: {
        id: "teleguiado",
        name: "Teleguiado",
        type: "extra",
        costPerRank: 1,
        isFlat: true,
        description: "Tenta novamente no turno seguinte.",
      },
    } satisfies ModifierInstance,
    {
      id: "homing-weaken-2",
      modifierId: "teleguiado",
      modifier: {
        id: "teleguiado",
        name: "Teleguiado",
        type: "extra",
        costPerRank: 1,
        isFlat: true,
        description: "Tenta novamente no turno seguinte.",
      },
    } satisfies ModifierInstance,
  ],
};

const secondaryPower: Power = {
  ...power,
  id: "multiattack-weaken-secondary-power-1",
  name: "Dreno múltiplo retardado",
  modifiers: [
    ...power.modifiers,
    {
      id: "secondary-effect-1",
      modifierId: "efeito-secundario",
      modifier: {
        id: "efeito-secundario",
        name: "Efeito Secundário",
        type: "extra",
        costPerRank: 1,
        description: "Repete o efeito no turno seguinte.",
      },
    } satisfies ModifierInstance,
  ],
};

const progressiveModifier: ModifierInstance = {
  id: "progressive-1",
  modifierId: "progressiva",
  modifier: {
    id: "progressiva",
    name: "Progressiva",
    type: "extra",
    costPerRank: 2,
    description: "Aumenta a perda com manutenção.",
  },
};

const concentrationModifier: ModifierInstance = {
  id: "concentration-weaken-1",
  modifierId: "concentracao-enfraquecer",
  modifier: {
    id: "concentracao-enfraquecer",
    name: "Concentração",
    type: "extra",
    costPerRank: 1,
    appliesTo: ["enfraquecer"],
    description: "Mantém o Enfraquecer com uma ação padrão.",
  },
};

const concentrationPower: Power = {
  ...power,
  id: "multiattack-weaken-concentration-power-1",
  modifiers: [...power.modifiers, concentrationModifier],
};

const targetCharacter = {
  attributes: [
    { id: "VIG", value: 3 },
    { id: "PRO", value: 2 },
    { id: "INT", value: 1 },
    { id: "PRE", value: 1 },
  ],
  defenses: {
    aparar: 2,
    esquiva: 1,
    fortitude: 2,
    resistencia: 3,
    vontade: 2,
  },
};

const genericConcentrationPower: Power = {
  ...power,
  id: "multiattack-weaken-generic-concentration-power-1",
  modifiers: [
    ...power.modifiers,
    {
      id: "generic-concentration-1",
      modifierId: "concentracao",
      modifier: {
        id: "concentracao",
        name: "Concentração",
        type: "falha",
        costPerRank: -1,
        description: "Muda a duração do efeito.",
      },
    } satisfies ModifierInstance,
  ],
};

function createStartedEncounter() {
  let encounter = createEncounterState("encounter-1");
  for (const participant of [
    { id: "hero-1", label: "Herói", initiative: 10 },
    { id: "villain-1", label: "Vilão 1", initiative: 5 },
    { id: "villain-2", label: "Vilão 2", initiative: 1 },
    { id: "villain-3", label: "Vilão 3", initiative: 0 },
  ]) {
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant,
    }).state;
  }
  return applyEncounterEvent(encounter, { type: "start-encounter" }).state;
}

function target(
  targetId: string,
  traitId = "forca",
  resistanceModifiers: PowerMultiattackWeakenRequest["targets"][number]["resistanceModifiers"] = [],
  targetDefenseValue = 10,
  targetIsInsubstantial?: boolean,
) {
  return {
    targetId,
    targetDefense: {
      label: "Esquiva",
      value: targetDefenseValue,
      kind: "defesa" as const,
    },
    traitId,
    resistanceModifiers,
    ...(targetIsInsubstantial === undefined ? {} : { targetIsInsubstantial }),
  };
}

function advanceToHeroTurn(
  encounter: ReturnType<typeof createStartedEncounter>,
) {
  let current = encounter;
  for (let index = 0; index < 4; index += 1) {
    current = applyEncounterEvent(current, { type: "advance-turn" }).state;
  }
  return current;
}

function request(
  overrides: Partial<PowerMultiattackWeakenRequest> = {},
): PowerMultiattackWeakenRequest {
  return {
    power,
    actorId: "hero-1",
    rule: { effectId: "enfraquecer", actionType: "standard" },
    modifiers: [],
    targets: [target("villain-1"), target("villain-2")],
    ...overrides,
  };
}

function sessionWithCappedConcentrationTrait() {
  const weakenedTrait = {
    id: `power:${concentrationPower.id}:effect:enfraquecer:trait:forca`,
    participantId: "villain-1",
    traitId: "forca",
    points: 5,
    maximum: 5,
    source: `power:${concentrationPower.id}:effect:enfraquecer`,
    descriptors: [],
    concentration: true,
  } as WeakenedTrait;
  return applySessionEvent(createSessionState(), {
    type: "apply-weakened-trait",
    weakenedTrait,
  }).state;
}

function sessionWithAbsentAbilities(
  participants: Readonly<Record<string, readonly AbilityId[]>>,
) {
  let session = createSessionState();
  for (const [participantId, absentAbilities] of Object.entries(participants)) {
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId,
      kind: "character",
      absentAbilities,
    }).state;
  }
  return session;
}

describe("executePowerMultiattackWithWeaken", () => {
  it("isolates Absent Ability automatic failure to one target", () => {
    const rollD20 = vi
      .fn<() => number>()
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(1);

    const result = executePowerMultiattackWithWeakenOutcome(
      createStartedEncounter(),
      sessionWithAbsentAbilities({
        "villain-1": ["VIG"],
        "villain-2": [],
      }),
      request({
        targets: [
          { ...target("villain-1"), targetCharacter },
          { ...target("villain-2"), targetCharacter },
        ],
      }),
      rollD20,
    );

    expect(result.kind).toBe("resolved");
    if (result.kind === "resolved") {
      const [automatic, resolved] = result.use.attacks;
      expect(automatic.kind).toBe("automatic-failure");
      if (automatic.kind === "automatic-failure") {
        expect(automatic.absentAbilities).toEqual(["VIG"]);
        expect(automatic.resistance).toBeNull();
        expect(automatic.lostPoints).toBe(0);
        expect(automatic.consequence).toBe("not-applied");
      }
      expect(resolved.kind).toBe("resolved");
      if (resolved.kind === "resolved") {
        expect(resolved.resistance).not.toBeNull();
        expect(resolved.lostPoints).toBeGreaterThan(0);
      }
      expect(result.use.session.participants["villain-1"].weakenedTraits).toBe(
        undefined,
      );
      expect(
        result.use.session.participants["villain-2"].weakenedTraits,
      ).toHaveLength(1);
    }
    expect(rollD20).toHaveBeenCalledTimes(3);
  });

  it("schedules Secondary Weaken only for successful targets", () => {
    const result = executePowerMultiattackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        power: secondaryPower,
        targets: [
          target("villain-1"),
          target("villain-2"),
          target("villain-3"),
        ],
      }),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(1),
    );

    expect(
      result.attacks.map((entry) => entry.attack.resolution.outcome),
    ).toEqual(["hit", "miss", "hit"]);
    expect(result.secondaryWeakens).toHaveLength(2);
    expect(result.secondaryWeakens.map((entry) => entry.use.targetId)).toEqual([
      "villain-1",
      "villain-3",
    ]);
    expect(
      result.secondaryWeakens.map((entry) => entry.initialTurnKey),
    ).toEqual(["1:hero-1", "1:hero-1"]);
    expect(result.attacks[0].secondaryEffect).toEqual(
      result.secondaryWeakens[0],
    );
    expect(result.attacks[1].secondaryEffect).toBeUndefined();
    expect(
      result.secondaryEffectSchedules.map((schedule) => schedule.dueTurnKey),
    ).toEqual(["2:hero-1", "2:hero-1"]);
  });

  it("resolves Weaken only for hits and consumes one action", () => {
    const roller = vi
      .fn()
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(12);

    const result = executePowerMultiattackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request(),
      roller,
    );

    expect(
      result.attacks.map((entry) => entry.attack.resolution.outcome),
    ).toEqual(["hit", "miss"]);
    expect(result.attacks[0].status).toBe("weakened");
    expect(result.attacks[0].lostPoints).toBe(3);
    expect(result.attacks[1].status).toBe("miss");
    expect(result.attacks[1].resistance).toBeNull();
    expect(
      result.session.participants["villain-1"].weakenedTraits,
    ).toHaveLength(1);
    expect(roller).toHaveBeenCalledTimes(3);
    expect(result.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    });
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
  });

  it("publishes one independent Concentration request per weakened target", () => {
    const result = executePowerMultiattackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({ power: concentrationPower }),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(1),
    );

    expect(result.concentrationWeakens).toHaveLength(2);
    expect(result.concentrationWeakens.map((entry) => entry.targetId)).toEqual([
      "villain-1",
      "villain-2",
    ]);
    expect(
      result.attacks.map((entry) => entry.concentration?.targetId),
    ).toEqual(["villain-1", "villain-2"]);
    expect(result.attacks[0].concentration).toEqual(
      result.concentrationWeakens[0],
    );
  });

  it("does not publish Concentration for a miss, resistance, capped result or generic duration flaw", () => {
    const missOrResisted = executePowerMultiattackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        power: concentrationPower,
        targets: [target("villain-1"), target("villain-2")],
      }),
      vi
        .fn()
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(20),
    );
    const capped = executePowerMultiattackWithWeaken(
      createStartedEncounter(),
      sessionWithCappedConcentrationTrait(),
      request({ power: concentrationPower }),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(1),
    );
    const generic = executePowerMultiattackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({ power: genericConcentrationPower }),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(1),
    );

    expect(missOrResisted.concentrationWeakens).toEqual([]);
    expect(capped.attacks[0].status).toBe("capped");
    expect(capped.concentrationWeakens).toEqual([]);
    expect(generic.attacks[0].status).toBe("weakened");
    expect(generic.concentrationWeakens).toEqual([]);
  });

  it("publishes a specialized Homing queue for every missed target", () => {
    const result = executePowerMultiattackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        power: homingPower,
        targets: [target("villain-1"), target("villain-2")],
      }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );

    expect(result.attacks.map((entry) => entry.status)).toEqual([
      "miss",
      "miss",
    ]);
    expect(result.homing).toMatchObject({
      attemptsRemaining: 2,
      nextTurnKey: "2:hero-1",
    });
    expect(result.homing?.uses).toHaveLength(2);
    expect(result.homing?.uses.map(({ use }) => use.use.targetId)).toEqual([
      "villain-1",
      "villain-2",
    ]);
    expect(result.homing?.uses.map(({ effectRank }) => effectRank)).toEqual([
      5, 5,
    ]);
    expect(result.homing?.uses[0].use.traitId).toBe("forca");
    expect(result.homing?.uses[0].use.use.modifiers).toEqual([
      { label: "Multiattack", value: -2 },
    ]);
  });

  it("preserves action context in the specialized Homing queue", () => {
    const result = executePowerMultiattackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        power: homingPower,
        actionNature: "mental",
        checkTrait: "fighting",
        targets: [target("villain-1"), target("villain-2")],
      }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );

    expect(result.homing?.uses[0].use.use).toMatchObject({
      actionNature: "mental",
      checkTrait: "fighting",
    });
  });

  it("retries a selected target with the complete Weaken consequence", () => {
    const initial = executePowerMultiattackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        power: homingPower,
        targets: [target("villain-1"), target("villain-2")],
      }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );
    const pending = initial.homing as PowerHomingMultiTargetWeakenRequest;

    const retry = executeHomingMultiTargetPowerAttackWithWeaken(
      advanceToHeroTurn(initial.encounter),
      initial.session,
      pending,
      "villain-2",
      vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(1),
    );

    expect(retry.attack.status).toBe("weakened");
    expect(retry.attack.attack.execution.action).toMatchObject({
      actionType: "free",
      participantId: "hero-1",
    });
    expect(retry.attack.attack.homing).toBeUndefined();
    expect(retry.attack.weakenedTrait).toMatchObject({
      participantId: "villain-2",
      traitId: "forca",
    });
    expect(retry.session.participants["villain-2"].weakenedTraits).toHaveLength(
      1,
    );
    expect(retry.homing).toMatchObject({
      attemptsRemaining: 1,
      nextTurnKey: "3:hero-1",
    });
    expect(retry.homing?.uses.map(({ use }) => use.use.targetId)).toEqual([
      "villain-1",
    ]);
    expect(retry.encounter.actionsByParticipant["hero-1"].free).toBe(1);
  });

  it("isolates Absent Ability automatic failure in a Homing retry", () => {
    const initial = executePowerMultiattackWithWeakenOutcome(
      createStartedEncounter(),
      sessionWithAbsentAbilities({
        "villain-1": ["VIG"],
        "villain-2": [],
      }),
      request({
        power: homingPower,
        targets: [
          { ...target("villain-1"), targetCharacter },
          { ...target("villain-2"), targetCharacter },
        ],
      }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );

    expect(initial.kind).toBe("resolved");
    if (initial.kind !== "resolved" || initial.use.homing === undefined) {
      throw new Error("expected a resolved Homing queue");
    }

    const roller = vi.fn(() => 20);
    const retry = executeHomingMultiTargetPowerAttackWithWeakenOutcome(
      advanceToHeroTurn(initial.use.encounter),
      initial.use.session,
      initial.use.homing,
      "villain-1",
      roller,
    );

    expect(retry.kind).toBe("automatic-failure");
    if (retry.kind === "automatic-failure") {
      expect(retry.absentAbilities).toEqual(["VIG"]);
      expect(retry.attack.execution.resolution.outcome).toBe("hit");
      expect(retry.resistance).toBeNull();
      expect(retry.lostPoints).toBe(0);
      expect(retry.session.participants["villain-1"].weakenedTraits).toBe(
        undefined,
      );
      expect(retry.homing).toMatchObject({
        attemptsRemaining: 1,
        nextTurnKey: "3:hero-1",
      });
      expect(retry.homing?.uses.map(({ use }) => use.use.targetId)).toEqual([
        "villain-2",
      ]);
    }
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("keeps an eligible Homing retry on the resolved outcome boundary", () => {
    const initial = executePowerMultiattackWithWeakenOutcome(
      createStartedEncounter(),
      createSessionState(),
      request({
        power: homingPower,
        targets: [
          { ...target("villain-1"), targetCharacter },
          { ...target("villain-2"), targetCharacter },
        ],
      }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );

    if (initial.kind !== "resolved" || initial.use.homing === undefined) {
      throw new Error("expected a resolved Homing queue");
    }

    const retry = executeHomingMultiTargetPowerAttackWithWeakenOutcome(
      advanceToHeroTurn(initial.use.encounter),
      initial.use.session,
      initial.use.homing,
      "villain-1",
      vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(1),
    );

    expect(retry.kind).toBe("resolved");
    if (retry.kind === "resolved") {
      expect(retry.use.attack.status).toBe("weakened");
      expect(retry.use.homing?.uses.map(({ use }) => use.use.targetId)).toEqual(
        ["villain-2"],
      );
    }
  });

  it("keeps a selected target after an ordinary miss and consumes one attempt", () => {
    const initial = executePowerMultiattackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        power: homingPower,
        targets: [target("villain-1"), target("villain-2")],
      }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );

    const retry = executeHomingMultiTargetPowerAttackWithWeaken(
      advanceToHeroTurn(initial.encounter),
      initial.session,
      initial.homing as PowerHomingMultiTargetWeakenRequest,
      "villain-1",
      () => 1,
    );

    expect(retry.attack.status).toBe("miss");
    expect(retry.homing).toMatchObject({ attemptsRemaining: 1 });
    expect(retry.homing?.uses.map(({ use }) => use.use.targetId)).toEqual([
      "villain-1",
      "villain-2",
    ]);
    expect(retry.session).toEqual(initial.session);
  });

  it("rejects a retry before rolling when the target is not pending or the turn is stale", () => {
    const initial = executePowerMultiattackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        power: homingPower,
        targets: [target("villain-1"), target("villain-2")],
      }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );
    const roller = vi.fn(() => 20);

    expect(() =>
      executeHomingMultiTargetPowerAttackWithWeaken(
        initial.encounter,
        initial.session,
        initial.homing as PowerHomingMultiTargetWeakenRequest,
        "villain-1",
        roller,
      ),
    ).toThrow("turn key");
    expect(roller).not.toHaveBeenCalled();

    expect(() =>
      executeHomingMultiTargetPowerAttackWithWeaken(
        advanceToHeroTurn(initial.encounter),
        initial.session,
        initial.homing as PowerHomingMultiTargetWeakenRequest,
        "villain-3",
        roller,
      ),
    ).toThrow("not pending");
    expect(roller).not.toHaveBeenCalled();
  });

  it("schedules Progressive Weaken independently for every weakened hit", () => {
    const progressivePower: Power = {
      ...power,
      id: "multiattack-weaken-progressive-power-1",
      modifiers: [...power.modifiers, progressiveModifier],
    };

    const result = executePowerMultiattackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({ power: progressivePower }),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(1),
    );

    expect(result.attacks.map((entry) => entry.status)).toEqual([
      "weakened",
      "weakened",
    ]);
    expect(result.progressiveWeakenSchedules).toHaveLength(2);
    expect(
      result.progressiveWeakenSchedules.map(
        (schedule) => schedule.request.targetId,
      ),
    ).toEqual(["villain-1", "villain-2"]);
    expect(
      result.progressiveWeakenSchedules.map((schedule) => schedule.dueTurnKey),
    ).toEqual(["1:villain-1", "1:villain-2"]);
    expect(
      result.attacks.map((entry) => entry.progressiveWeakenSchedule),
    ).toEqual(result.progressiveWeakenSchedules);
  });

  it("propagates each target recovery policy to its weakened trait", () => {
    const result = executePowerMultiattackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        targets: [
          { ...target("villain-1"), recoveryPolicy: "manual" },
          target("villain-2"),
        ],
      }),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(20),
    );

    expect(result.attacks[0].weakenedTrait).toMatchObject({
      recoveryPolicy: "manual",
    });
  });

  it("chains independent resistance and trait results in target order", () => {
    const result = executePowerMultiattackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        targets: [
          target("villain-1", "forca", [{ label: "Resistência", value: 5 }]),
          target("villain-2", "vigor", [{ label: "Resistência", value: 20 }]),
        ],
      }),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(20),
    );

    expect(result.attacks.map((entry) => entry.status)).toEqual([
      "weakened",
      "resisted",
    ]);
    expect(result.attacks[0].weakenedTrait).toMatchObject({
      participantId: "villain-1",
      traitId: "forca",
      points: 5,
    });
    expect(result.attacks[1].weakenedTrait).toBeNull();
    expect(result.events).toEqual([
      ...result.attacks[0].events,
      ...result.attacks[1].events,
    ]);
    expect(
      result.session.participants["villain-1"].weakenedTraits,
    ).toHaveLength(1);
    expect(result.session.participants["villain-2"]).toBeUndefined();
  });

  it("uses alternate resistance supplied by the power without the single-target bonus", () => {
    const alternatePower: Power = {
      ...power,
      id: "multiattack-weaken-alternate-power-1",
      effectOptions: {
        enfraquecer: { enfraquecerResistencia: "vontade" },
      },
      modifiers: [
        ...power.modifiers,
        {
          id: "alternate-resistance-1",
          modifierId: "resistencia-alternativa",
          modifier: {
            id: "resistencia-alternativa",
            name: "Resistência Alternativa",
            type: "extra",
            costPerRank: 1,
            description: "Usa Vontade.",
          },
        } satisfies ModifierInstance,
      ],
    };

    const result = executePowerMultiattackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        power: alternatePower,
        targets: [
          target("villain-1", "forca", [{ label: "Vontade", value: 3 }], 5),
          target("villain-2"),
        ],
      }),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(15),
    );

    expect(result.attacks[0].attack.resolution.check.degree).toBe(2);
    expect(result.attacks[0].resistance?.request.save).toBe("vontade");
    expect(result.attacks[0].resistance?.request.difficulty.value).toBe(15);
  });

  it("applies the effective Affects Insubstantial rank per target", () => {
    const insubstantialPower: Power = {
      ...power,
      id: "multiattack-weaken-insubstantial-power-1",
      modifiers: [
        ...power.modifiers,
        {
          id: "affects-insubstantial-1",
          modifierId: "afeta-intangivel",
          modifier: {
            id: "afeta-intangivel",
            name: "Afeta Intangível",
            type: "extra",
            costPerRank: 1,
            description: "Afeta alvos intangíveis.",
          },
        } satisfies ModifierInstance,
      ],
    };

    const result = executePowerMultiattackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        power: insubstantialPower,
        targets: [
          target("villain-1", "forca", [], 10, true),
          target("villain-2"),
        ],
      }),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(1),
    );

    expect(result.attacks[0].resistance?.request.difficulty.value).toBe(12);
    expect(result.attacks[0].weakenedTrait?.maximum).toBe(2);
    expect(result.attacks[0].lostPoints).toBe(2);
  });

  it.each([
    ["trait id", { ...target("villain-1"), traitId: "" }, "trait id"],
    [
      "resistance modifiers",
      { ...target("villain-1"), resistanceModifiers: undefined },
      "resistance modifiers",
    ],
  ])("rejects missing %s before rolling", (_label, invalidTarget, message) => {
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerMultiattackWithWeaken(
        createStartedEncounter(),
        createSessionState(),
        request({ targets: [invalidTarget as never, target("villain-2")] }),
        roller,
      ),
    ).toThrow(message);
    expect(roller).not.toHaveBeenCalled();
  });
});

it.each([true, false])("Multiattack retries only the matching defender, not the other target: %s", (matches) => {
  const initial = createStartedEncounter();
  const id = "villain-1";
  const focus = { kind: "effect", effectId: "enfraquecer", descriptor: "shadow" } as const;
  const sheet = { ...targetCharacter, id: "linked-sheet", userId: id, advantages: [{
    id: "sc", advantageId: "segunda_chance", ranks: 1, secondChanceFocuses: [focus],
  }] };
  const board = { ...initial, participants: { ...initial.participants, [id]: {
    ...initial.participants[id], characterId: sheet.id,
  } } };
  const approved = setEncounterSecondChanceApproval(board, id, sheet, focus, true);
  const dice = [16, 16, 1, ...(matches ? [20] : []), 1];
  const roll = vi.fn(() => {
    const die = dice.shift();
    if (die === undefined) throw Error("Unexpected roll");
    return die;
  });
  const result = executePowerMultiattackWithWeakenOutcome(
    approved, sessionWithAbsentAbilities({ [id]: [], "villain-2": [] }),
    request({ power: { ...power, descriptors: [matches ? "shadow" : "wind"] },
      targets: [{ ...target(id), targetCharacter: sheet }, { ...target("villain-2"), targetCharacter }],
    }), roll,
  );
  expect(result.kind).toBe("resolved");
  if (result.kind !== "resolved") throw Error("Expected resolved Weaken");
  expect(result.use.attacks.map(({ resistance }) => resistance?.outcome))
    .toEqual([matches ? "resisted" : "failed", "failed"]);
  expect(roll).toHaveBeenCalledTimes(matches ? 5 : 4);
});
