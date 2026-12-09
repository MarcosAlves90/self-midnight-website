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
} from "../../session-state";
import type { Effect, ModifierInstance, Power } from "../../powers";
import { executePowerAttack } from "./execute-power-attack";
import {
  executePowerAttackWithAffliction,
  executePowerAttackWithAfflictionOutcome,
  executeHomingPowerAttackWithAffliction,
  resolvePowerAfflictionAfterHit,
  type PowerHomingAfflictionRequest,
  type PowerAttackWithAfflictionRequest,
} from "./execute-power-attack-affliction";
import { createAfflictionStages } from "./execute-power-saving-affliction";

const effect: Effect = {
  id: "aflicao",
  name: "Aflição",
  baseCost: 1,
  description: "Condição",
  category: "ataque",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const power: Power = {
  id: "power-1",
  name: "Laço mental",
  effects: [effect],
  rank: 5,
  descriptors: [],
  modifiers: [],
  effectOptions: {
    aflicao: {
      aflicaoResistencia: "vontade",
      aflicaoGrau1: "tonto",
      aflicaoGrau2: "atordoado",
      aflicaoGrau3: "incapacitado",
    },
  },
};

const homingPower: Power = {
  ...power,
  id: "homing-power-1",
  effects: [{ ...effect, range: "distancia" }],
  modifiers: [
    {
      id: "teleguiado-1",
      modifierId: "teleguiado",
      modifier: {
        id: "teleguiado",
        name: "Teleguiado",
        type: "extra",
        costPerRank: 1,
        description: "Tenta novamente no próximo turno.",
      },
    },
  ],
};

const homingPowerWithTwoAttempts: Power = {
  ...homingPower,
  id: "homing-power-2",
  modifiers: [
    ...homingPower.modifiers,
    {
      id: "teleguiado-2",
      modifierId: "teleguiado",
      modifier: homingPower.modifiers[0].modifier,
    },
  ],
};

const secondaryEffectModifier: ModifierInstance = {
  id: "secondary-effect-1",
  modifierId: "efeito-secundario",
  modifier: {
    id: "efeito-secundario",
    name: "Efeito Secundário",
    type: "extra",
    costPerRank: 1,
    description: "Repete o efeito na rodada seguinte.",
  },
};

const secondaryPower: Power = {
  ...power,
  id: "secondary-affliction-power-1",
  modifiers: [secondaryEffectModifier],
};

const progressivePower: Power = {
  ...power,
  id: "progressive-affliction-power-1",
  modifiers: [
    {
      id: "progressive-1",
      modifierId: "progressiva",
      modifier: {
        id: "progressiva",
        name: "Progressiva",
        type: "extra",
        costPerRank: 2,
        description: "Aumenta um grau por rodada.",
      },
    } satisfies ModifierInstance,
  ],
};

const concentrationModifier: ModifierInstance = {
  id: "concentration-1",
  modifierId: "concentracao-aflicao",
  modifier: {
    id: "concentracao-aflicao",
    name: "Concentração",
    type: "extra",
    costPerRank: 1,
    appliesTo: ["aflicao"],
    description: "Mantém a aflição com uma ação padrão.",
  },
};

const concentrationPower: Power = {
  ...power,
  id: "concentration-affliction-power-1",
  modifiers: [concentrationModifier],
};

const homingSecondaryPower: Power = {
  ...homingPower,
  id: "homing-secondary-affliction-power-1",
  modifiers: [...homingPower.modifiers, secondaryEffectModifier],
};

function createStartedEncounter() {
  let encounter = createEncounterState("encounter-1");
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: { id: "hero-1", label: "Herói", initiative: 10 },
  }).state;
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: { id: "villain-1", label: "Vilão", initiative: 5 },
  }).state;
  return applyEncounterEvent(encounter, { type: "start-encounter" }).state;
}

function request(): PowerAttackWithAfflictionRequest {
  return {
    use: {
      power,
      actorId: "hero-1",
      targetId: "villain-1",
      rule: { effectId: "aflicao", actionType: "standard" },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
    },
    resistanceModifiers: [],
    conditionInstanceIdPrefix: "attack-1",
  };
}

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

function sessionWithAbsentAbilities(absentAbilities: readonly AbilityId[]) {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "villain-1",
    kind: "character",
    absentAbilities,
  }).state;
}

function homingRequest(): PowerAttackWithAfflictionRequest {
  return {
    ...request(),
    use: { ...request().use, power: homingPower },
  };
}

function secondaryRequest(): PowerAttackWithAfflictionRequest {
  return {
    ...request(),
    use: { ...request().use, power: secondaryPower },
  };
}

function progressiveRequest(): PowerAttackWithAfflictionRequest {
  return {
    ...request(),
    use: { ...request().use, power: progressivePower },
  };
}

function concentrationRequest(): PowerAttackWithAfflictionRequest {
  return {
    ...request(),
    use: { ...request().use, power: concentrationPower },
  };
}

function homingSecondaryRequest(): PowerAttackWithAfflictionRequest {
  return {
    ...request(),
    use: { ...request().use, power: homingSecondaryPower },
  };
}

function homingRetryRequest(
  attemptsRemaining = 1,
): PowerHomingAfflictionRequest {
  return {
    use: homingRequest(),
    attemptsRemaining,
    nextTurnKey: "2:hero-1",
  };
}

function createEncounterAtNextHeroTurn() {
  let encounter = createStartedEncounter();
  encounter = applyEncounterEvent(encounter, { type: "advance-turn" }).state;
  return applyEncounterEvent(encounter, { type: "advance-turn" }).state;
}

describe("executePowerAttackWithAffliction", () => {
  it("does not roll resistance or apply a condition after a hit with absent ability", () => {
    const roller = vi.fn(() => 15);

    const result = executePowerAttackWithAfflictionOutcome(
      createStartedEncounter(),
      sessionWithAbsentAbilities(["PRO"]),
      {
        ...request(),
        targetCharacter,
      },
      roller,
    );

    expect(result.kind).toBe("automatic-failure");
    if (result.kind === "automatic-failure") {
      expect(result.attack.execution.resolution.outcome).toBe("hit");
      expect(result.absentAbilities).toEqual(["PRO"]);
      expect(result.resistance).toBeNull();
      expect(result.application).toBeNull();
      expect(result.consequence).toBe("not-applied");
      expect(result.session.participants["villain-1"].conditions).toEqual([]);
      expect(
        result.session.participants["villain-1"].temporaryModifiers,
      ).toEqual([]);
    }
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("preserves a miss without attempting resistance", () => {
    const roller = vi.fn(() => 1);

    const result = executePowerAttackWithAfflictionOutcome(
      createStartedEncounter(),
      sessionWithAbsentAbilities(["PRO"]),
      {
        ...request(),
        targetCharacter,
      },
      roller,
    );

    expect(result.kind).toBe("resolved");
    if (result.kind === "resolved") {
      expect(result.use.attack.execution.resolution.outcome).toBe("miss");
      expect(result.use.resistance).toBeNull();
      expect(result.use.application).toBeNull();
    }
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("keeps the legacy resistance and application for an eligible character", () => {
    const roller = vi
      .fn<() => number>()
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(10);

    const result = executePowerAttackWithAfflictionOutcome(
      createStartedEncounter(),
      createSessionState(),
      {
        ...request(),
        targetCharacter,
      },
      roller,
    );

    expect(result.kind).toBe("resolved");
    if (result.kind === "resolved") {
      expect(result.use.attack.execution.resolution.outcome).toBe("hit");
      expect(result.use.resistance).not.toBeNull();
      expect(result.use.application).not.toBeNull();
    }
    expect(roller).toHaveBeenCalledTimes(2);
  });

  it("exposes the post-hit pipeline for composed attack results", () => {
    const use = request();
    const attack = executePowerAttack(
      createStartedEncounter(),
      use.use,
      () => 15,
    );
    const stagePlan = createAfflictionStages(
      power,
      "aflicao",
      "villain-1",
      "composed-1",
    );

    const result = resolvePowerAfflictionAfterHit({
      attack: { ...attack, criticalHit: attack.execution.criticalHit },
      request: use,
      session: createSessionState(),
      save: stagePlan.save,
      stages: stagePlan.stages,
      rollD20: () => 9,
    });

    expect(result.resistance.outcome).toBe("failed");
    expect(result.application.stage?.condition.conditionId).toBe("atordoado");
  });

  it("resolves attack and affliction resistance as one standard action", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9);

    const result = executePowerAttackWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      request(),
      rollD20,
    );

    expect(rollD20).toHaveBeenCalledTimes(2);
    expect(result.attack.execution.resolution.outcome).toBe("hit");
    expect(result.resistance?.request.save).toBe("vontade");
    expect(result.resistance?.outcome).toBe("failed");
    expect(result.application?.stage?.condition.conditionId).toBe("atordoado");
    expect(result.session.participants["villain-1"].conditions).toEqual([
      expect.objectContaining({
        id: "attack-1:degree-2",
        conditionId: "atordoado",
      }),
    ]);
    expect(result.attack.execution.action.type).toBe("spend-action");
  });

  it.each([
    [9, "failed", 3],
    [20, "resisted", undefined],
  ] as const)("applies the worst configured Affliction only after a minion fails its save (%s)", (savingDie, outcome, degree) => {
    const encounter = { ...createStartedEncounter(), minionParticipantIds: ["villain-1"] };
    const result = executePowerAttackWithAffliction(encounter, createSessionState(), request(),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(savingDie));
    expect(result.resistance?.outcome).toBe(outcome);
    expect(result.application?.stage?.failureDegree).toBe(degree);
    if (outcome === "failed") expect(result.resistance?.check.degree).toBe(-2);
    else expect(result.application?.events).toEqual([]);
  });

  it.each([[14, "failed", 3], [15, "resisted", undefined]] as const)(
    "never combines cumulative escalation with the worst minion stage on a direct save (%s)",
    (die, outcome, degree) => {
      const cumulativeAffliction = {
  id: "cumulative-affliction-test",
  modifierId: "cumulativo",
  modifier: { id: "cumulativo", name: "Cumulative", type: "extra" as const, costPerRank: 1, description: "" },
};
      const direct = request();
      const encounter = { ...createStartedEncounter(), minionParticipantIds: ["villain-1"] };
      const result = executePowerAttackWithAffliction(encounter, createSessionState(), {
        ...direct, use: { ...direct.use, power: { ...direct.use.power, modifiers: [cumulativeAffliction] } },
      }, vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(die));
      expect(result.resistance?.check.total).toBe(die);
      expect(result.resistance?.outcome).toBe(outcome);
      expect(result.application?.stage?.failureDegree).toBe(degree);
    },
  );

  it("applies the increased-effect critical option to the Affliction resistance DC", () => {
    const result = executePowerAttackWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      { ...request(), criticalEffect: "increased-effect" },
      vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(15),
    );

    expect(result.attack.execution.criticalHit).toBe(true);
    expect(result.resistance?.request.difficulty.value).toBe(20);
  });

  it("returns a Concentration continuation after a failed initial save", () => {
    const result = executePowerAttackWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      concentrationRequest(),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9),
    );

    expect(result.application?.stage?.failureDegree).toBe(2);
    expect(result).toHaveProperty("concentration");
    expect(result.concentration).toMatchObject({
      encounterId: "encounter-1",
      actorId: "hero-1",
      targetId: "villain-1",
      effectId: "aflicao",
      effectRank: 5,
      lastMaintainedTurnKey: "1:hero-1",
      nextMaintenanceTurnKey: "2:hero-1",
    });
  });

  it("does not return Concentration after a resisted or third-degree initial save", () => {
    const resisted = executePowerAttackWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      concentrationRequest(),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(15),
    );
    const thirdDegree = executePowerAttackWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      concentrationRequest(),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(1),
    );

    expect(resisted.concentration).toBeUndefined();
    expect(thirdDegree.application?.stage?.failureDegree).toBe(3);
    expect(thirdDegree.concentration).toBeUndefined();
  });

  it("exposes a Progressive Affliction schedule after an initial failed save", () => {
    const result = executePowerAttackWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      progressiveRequest(),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9),
    );

    expect(result.application?.stage?.failureDegree).toBe(2);
    expect(result.progressiveAfflictionSchedule).toMatchObject({
      initialTurnKey: "1:hero-1",
      dueTurnKey: "2:villain-1",
      request: {
        actorId: "hero-1",
        targetId: "villain-1",
        effectId: "aflicao",
        conditionInstanceIdPrefix: "attack-1",
      },
    });
  });

  it("exposes a Secondary Affliction request and schedule after a hit", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(10);

    const result = executePowerAttackWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      secondaryRequest(),
      rollD20,
    );

    expect(result.secondaryEffect).toMatchObject({
      initialTurnKey: "1:hero-1",
    });
    expect(result.secondaryEffect?.effectRank).toBeUndefined();
    expect(result.secondaryEffectSchedule).toMatchObject({
      kind: "affliction",
      dueTurnKey: "2:hero-1",
    });
    expect(result.secondaryEffectSchedule?.request).toBe(
      result.secondaryEffect,
    );
  });

  it("does not expose a Secondary Affliction schedule after a miss", () => {
    const result = executePowerAttackWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      secondaryRequest(),
      () => 1,
    );

    expect(result.secondaryEffect).toBeUndefined();
    expect(result.secondaryEffectSchedule).toBeUndefined();
  });

  it("does not roll or apply resistance when the attack misses", () => {
    const rollD20 = vi.fn(() => 1);
    const session = createSessionState();

    const result = executePowerAttackWithAffliction(
      createStartedEncounter(),
      session,
      request(),
      rollD20,
    );

    expect(rollD20).toHaveBeenCalledTimes(1);
    expect(result.attack.execution.resolution.outcome).toBe("miss");
    expect(result.resistance).toBeNull();
    expect(result.application).toBeNull();
    expect(result.session).toBe(session);
  });

  it("uses the resistance configured on the acquired Affliction", () => {
    const configuredPower: Power = {
      ...power,
      effectOptions: {
        aflicao: {
          ...power.effectOptions?.aflicao,
          aflicaoResistencia: "fortitude",
        },
      },
    };
    const rollD20 = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(10);

    const result = executePowerAttackWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      {
        ...request(),
        use: { ...request().use, power: configuredPower },
      },
      rollD20,
    );

    expect(result.resistance?.request.save).toBe("fortitude");
  });

  it("rejects an invalid affliction request before consuming the action", () => {
    const rollD20 = vi.fn(() => 15);
    const invalidRequest = {
      ...request(),
      resistanceModifiers: undefined,
    } as unknown as PowerAttackWithAfflictionRequest;

    expect(() =>
      executePowerAttackWithAffliction(
        createStartedEncounter(),
        createSessionState(),
        invalidRequest,
        rollD20,
      ),
    ).toThrow("affliction resistance modifiers must be a list");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects a missing condition prefix before rolling the attack", () => {
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executePowerAttackWithAffliction(
        createStartedEncounter(),
        createSessionState(),
        { ...request(), conditionInstanceIdPrefix: "" },
        rollD20,
      ),
    ).toThrow("condition instance id prefix must not be empty");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects a non-Affliction effect before rolling the attack", () => {
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executePowerAttackWithAffliction(
        createStartedEncounter(),
        createSessionState(),
        {
          ...request(),
          use: {
            ...request().use,
            rule: { ...request().use.rule, effectId: "missing-effect" },
          },
        },
        rollD20,
      ),
    ).toThrow();
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("returns a Homing continuation after an initial ranged miss", () => {
    const rollD20 = vi.fn(() => 1);

    const result = executePowerAttackWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      homingRequest(),
      rollD20,
    );

    expect(result.resistance).toBeNull();
    expect(result.homing).toMatchObject({
      use: homingRequest(),
      attemptsRemaining: 1,
      nextTurnKey: "2:hero-1",
    });
    expect(rollD20).toHaveBeenCalledTimes(1);
  });

  it("retries Homing with a free action and applies Affliction after a hit", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9);

    const result = executeHomingPowerAttackWithAffliction(
      createEncounterAtNextHeroTurn(),
      createSessionState(),
      homingRetryRequest(),
      rollD20,
    );

    expect(result.attack.execution.action).toMatchObject({
      type: "spend-action",
      actionType: "free",
    });
    expect(result.resistance?.outcome).toBe("failed");
    expect(result.application?.stage?.condition.conditionId).toBe("atordoado");
    expect(result.homing).toBeUndefined();
    expect(rollD20).toHaveBeenCalledTimes(2);
  });

  it("carries Secondary Affliction through a Homing hit", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(10);

    const result = executeHomingPowerAttackWithAffliction(
      createEncounterAtNextHeroTurn(),
      createSessionState(),
      {
        ...homingRetryRequest(),
        use: homingSecondaryRequest(),
      },
      rollD20,
    );

    expect(result.secondaryEffect).toBeDefined();
    expect(result.secondaryEffectSchedule?.dueTurnKey).toBe("3:hero-1");
  });

  it("carries the remaining Homing budget after another miss", () => {
    const retry = homingRetryRequest(2);
    const retryWithTwoApplications: PowerHomingAfflictionRequest = {
      ...retry,
      use: {
        ...retry.use,
        use: { ...retry.use.use, power: homingPowerWithTwoAttempts },
      },
    };

    const result = executeHomingPowerAttackWithAffliction(
      createEncounterAtNextHeroTurn(),
      createSessionState(),
      retryWithTwoApplications,
      () => 1,
    );

    expect(result.resistance).toBeNull();
    expect(result.homing).toMatchObject({
      attemptsRemaining: 1,
      nextTurnKey: "3:hero-1",
    });
  });

  it("rejects a stale Homing retry before rolling", () => {
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executeHomingPowerAttackWithAffliction(
        createEncounterAtNextHeroTurn(),
        createSessionState(),
        { ...homingRetryRequest(), nextTurnKey: "1:hero-1" },
        rollD20,
      ),
    ).toThrow("homing retry turn key does not match encounter turn");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects a broken Homing lock before rolling", () => {
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executeHomingPowerAttackWithAffliction(
        createEncounterAtNextHeroTurn(),
        createSessionState(),
        {
          ...homingRetryRequest(),
          use: {
            ...homingRetryRequest().use,
            use: {
              ...homingRetryRequest().use.use,
              rule: {
                ...homingRetryRequest().use.use.rule,
                homingBreakReason: "concealment",
              },
            },
          },
        },
        rollD20,
      ),
    ).toThrow("homing retry lock is no longer valid");
    expect(rollD20).not.toHaveBeenCalled();
  });
});

it.each([true, false])("uses Second Chance on a matching approved resistance: %s", (matches) => {
  const state = createStartedEncounter();
  const linked = { ...state, participants: { ...state.participants, "villain-1": {
    ...state.participants["villain-1"], characterId: "ficha", userId: "owner",
  } } };
  const focus = { kind: "effect", effectId: "aflicao", descriptor: "shadow" } as const;
  const defender = { ...targetCharacter, id: "ficha", userId: "owner", advantages: [{
    id: "sc-1", advantageId: "segunda_chance", ranks: 1, secondChanceFocuses: [focus],
  }] };
  const approved = setEncounterSecondChanceApproval(linked, "villain-1", defender, focus, true);
  const base = request();
  const roll = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(7).mockReturnValueOnce(20);
  const r = executePowerAttackWithAffliction(approved, createSessionState(), {
    ...base, targetCharacter: defender, use: {
      ...base.use, power: { ...base.use.power, descriptors: [matches ? "shadow" : "wind"] },
    },
  }, roll);
  expect(r.resistance?.outcome).toBe(matches ? "resisted" : "failed");
  expect(roll).toHaveBeenCalledTimes(matches ? 3 : 2);
});
