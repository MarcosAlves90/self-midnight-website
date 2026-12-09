import { setEncounterSecondChanceApproval } from "@/modules/encounter-state/domain/second-chance-approvals";
import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import {
  applySessionEvent,
  createSessionState,
  getWeakenedTraitPoints,
  type AbilityId,
} from "../../session-state";
import type { Effect, ModifierInstance, Power } from "../../powers";
import {
  executeHomingPowerAttackWithWeaken,
  executeProgressivePowerWeaken,
  executePowerAttackWithWeaken,
  executePowerAttackWithWeakenOutcome,
  resolvePowerWeakenAfterHit,
  type PowerHomingWeakenRequest,
  type ProgressivePowerWeakenRequest,
  type PowerAttackWithWeakenRequest,
} from "./execute-power-attack-weaken";
import { executePowerAttack } from "./execute-power-attack";

const effect: Effect = {
  id: "enfraquecer",
  name: "Enfraquecer",
  baseCost: 1,
  description: "Reduz uma característica",
  category: "ataque",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const power: Power = {
  id: "power-weaken-1",
  name: "Dreno de força",
  effects: [effect],
  rank: 5,
  descriptors: ["sombrio"],
  modifiers: [],
  effectOptions: {
    enfraquecer: {
      enfraquecerResistencia: "fortitude",
      enfraquecerAlvo: "forca",
    },
  },
};

const multiattackWeakenPower: Power = {
  ...power,
  id: "power-multiattack-weaken-1",
  modifiers: [
    {
      id: "multiattack-weaken-1",
      modifierId: "multiataque",
      modifier: {
        id: "multiataque",
        name: "Multiataque",
        type: "extra",
        costPerRank: 1,
        description: "Atinge um alvo múltiplas vezes.",
      },
    } satisfies ModifierInstance,
  ],
};

const willResistancePower: Power = {
  ...power,
  id: "power-weaken-will-1",
  effectOptions: {
    enfraquecer: {
      enfraquecerResistencia: "vontade",
      enfraquecerAlvo: "forca",
    },
  },
  modifiers: [
    {
      id: "alternate-resistance-1",
      modifierId: "resistencia-alternativa",
      modifier: {
        id: "resistencia-alternativa",
        name: "Resistência Alternativa",
        type: "extra",
        costPerRank: 1,
        description: "Usa uma resistência diferente.",
      },
    } satisfies ModifierInstance,
  ],
};

const willWithoutAlternateResistancePower: Power = {
  ...willResistancePower,
  id: "power-weaken-will-without-extra-1",
  modifiers: [],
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

const affectsInsubstantialPower: Power = {
  ...power,
  id: "power-weaken-insubstantial-1",
  modifiers: [
    {
      id: "afeta-intangivel-1",
      modifierId: "afeta-intangivel",
      modifier: {
        id: "afeta-intangivel",
        name: "Afeta Intangível",
        type: "extra",
        costPerRank: 1,
        isFlat: true,
        description: "Funciona contra alvos intangíveis.",
      },
    } satisfies ModifierInstance,
  ],
};

const incurablePower: Power = {
  ...power,
  modifiers: [
    {
      id: "incurable-1",
      modifierId: "incuravel",
      modifier: {
        id: "incuravel",
        name: "Incurável",
        type: "extra",
        costPerRank: 1,
        isFlat: true,
        appliesTo: ["enfraquecer"],
        description: "Não pode ser removido por Cura.",
      },
    } satisfies ModifierInstance,
  ],
};

const affectsObjectsPower: Power = {
  ...power,
  id: "power-weaken-objects-1",
  modifiers: [
    {
      id: "affects-objects-1",
      modifierId: "afeta-objetos",
      modifier: {
        id: "afeta-objetos",
        name: "Afeta Objetos",
        type: "extra",
        costPerRank: 1,
        appliesTo: ["enfraquecer"],
        description: "Permite enfraquecer objetos.",
      },
    } satisfies ModifierInstance,
  ],
};

const affectsOnlyObjectsPower: Power = {
  ...power,
  id: "power-weaken-only-objects-1",
  modifiers: [
    {
      id: "affects-only-objects-1",
      modifierId: "afeta-apenas-objetos",
      modifier: {
        id: "afeta-apenas-objetos",
        name: "Afeta Apenas Objetos",
        type: "extra",
        costPerRank: 0,
        appliesTo: ["enfraquecer"],
        description: "Afeta somente objetos.",
      },
    } satisfies ModifierInstance,
  ],
};

const progressivePower: Power = {
  ...power,
  id: "power-progressive-weaken-1",
  modifiers: [
    {
      id: "progressive-1",
      modifierId: "progressiva",
      modifier: {
        id: "progressiva",
        name: "Progressiva",
        type: "extra",
        costPerRank: 2,
        appliesTo: ["enfraquecer"],
        description: "Enfraquece novamente a cada turno.",
      },
    } satisfies ModifierInstance,
  ],
};

const homingWeakenPower: Power = {
  ...power,
  id: "power-homing-weaken-1",
  name: "Dreno teleguiado",
  effects: [{ ...effect, range: "distancia" }],
  modifiers: [
    {
      id: "homing-weaken-1",
      modifierId: "teleguiado",
      modifier: {
        id: "teleguiado",
        name: "Teleguiado",
        type: "extra",
        costPerRank: 1,
        isFlat: true,
        description: "Tenta novamente no próximo turno.",
      },
    } satisfies ModifierInstance,
  ],
};

const homingWeakenPowerWithTwoApplications: Power = {
  ...homingWeakenPower,
  id: "power-homing-weaken-2",
  modifiers: [
    ...homingWeakenPower.modifiers,
    {
      id: "homing-weaken-2",
      modifierId: "teleguiado",
      modifier: homingWeakenPower.modifiers[0].modifier,
    } satisfies ModifierInstance,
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
  id: "secondary-weaken-power-1",
  modifiers: [secondaryEffectModifier],
};

const homingSecondaryWeakenPower: Power = {
  ...homingWeakenPower,
  id: "homing-secondary-weaken-power-1",
  modifiers: [...homingWeakenPower.modifiers, secondaryEffectModifier],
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

function request(
  overrides: Partial<PowerAttackWithWeakenRequest> = {},
): PowerAttackWithWeakenRequest {
  return {
    use: {
      power,
      actorId: "hero-1",
      targetId: "villain-1",
      rule: { effectId: "enfraquecer", actionType: "standard" },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
    },
    traitId: "forca",
    resistanceModifiers: [],
    ...overrides,
  };
}

function multiattackRequest(
  targetDefenseValue: number,
): PowerAttackWithWeakenRequest {
  const current = request();
  return {
    ...current,
    use: {
      ...current.use,
      power: multiattackWeakenPower,
      targetDefense: {
        ...current.use.targetDefense,
        value: targetDefenseValue,
      },
    },
  };
}

function homingWeakenRequest(): PowerAttackWithWeakenRequest {
  const current = request();
  return {
    ...current,
    use: { ...current.use, power: homingWeakenPower },
  };
}

function secondaryRequest(): PowerAttackWithWeakenRequest {
  return {
    ...request(),
    use: { ...request().use, power: secondaryPower },
  };
}

function homingSecondaryWeakenRequest(): PowerAttackWithWeakenRequest {
  return {
    ...request(),
    use: { ...request().use, power: homingSecondaryWeakenPower },
  };
}

function specializedHomingWeakenRequest(): PowerHomingWeakenRequest {
  return {
    use: homingWeakenRequest(),
    attemptsRemaining: 1,
    nextTurnKey: "1:hero-1",
  };
}

function createObjectSession() {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "villain-1",
    kind: "object",
  }).state;
}

function sessionWithAbsentAbilities(absentAbilities: readonly AbilityId[]) {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "villain-1",
    kind: "character",
    absentAbilities,
  }).state;
}

function progressiveRequest(
  overrides: Partial<ProgressivePowerWeakenRequest> = {},
): ProgressivePowerWeakenRequest {
  return {
    power: progressivePower,
    actorId: "hero-1",
    targetId: "villain-1",
    effectId: "enfraquecer",
    traitId: "forca",
    resistanceModifiers: [],
    ...overrides,
  };
}

describe("executePowerAttackWithWeaken", () => {
  it("returns automatic failure after a hit when Fortitude needs an absent ability", () => {
    const roller = vi.fn(() => 15);
    let session = sessionWithAbsentAbilities(["VIG"]);
    session = applySessionEvent(session, {
      type: "apply-temporary-modifier",
      modifier: {
        id: "weaken-save-bonus",
        participantId: "villain-1",
        label: "Bônus temporário",
        value: 2,
        appliesTo: ["salvamento"],
        consumption: "next-applicable-check",
      },
    }).state;
    const before = structuredClone(session);
    const result = executePowerAttackWithWeakenOutcome(
      createStartedEncounter(),
      session,
      { ...request(), targetCharacter },
      roller,
    );

    expect(result.kind).toBe("automatic-failure");
    if (result.kind === "automatic-failure") {
      expect(result.attack.execution.resolution.outcome).toBe("hit");
      expect(result.absentAbilities).toEqual(["VIG"]);
      expect(result.resistance).toBeNull();
      expect(result.weakenedTrait).toBeNull();
      expect(result.lostPoints).toBe(0);
      expect(result.consequence).toBe("not-applied");
      expect(result.session.participants["villain-1"].weakenedTraits).toBe(
        undefined,
      );
      expect(
        result.session.participants["villain-1"].temporaryModifiers,
      ).toEqual([]);
      expect(result.events).toHaveLength(1);
    }
    expect(session).toEqual(before);
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("preserves a miss without rolling Weaken resistance for an absent ability", () => {
    const roller = vi.fn(() => 1);
    const result = executePowerAttackWithWeakenOutcome(
      createStartedEncounter(),
      sessionWithAbsentAbilities(["VIG"]),
      { ...request(), targetCharacter },
      roller,
    );

    expect(result.kind).toBe("resolved");
    if (result.kind === "resolved") {
      expect(result.use.status).toBe("miss");
      expect(result.use.resistance).toBeNull();
    }
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("uses the target character's Fortitude in the normal outcome", () => {
    const roller = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9);
    const result = executePowerAttackWithWeakenOutcome(
      createStartedEncounter(),
      createSessionState(),
      { ...request(), targetCharacter },
      roller,
    );

    expect(result.kind).toBe("resolved");
    if (result.kind === "resolved") {
      expect(result.use.resistance?.request.modifiers).toContainEqual({
        label: "Fortitude",
        value: 5,
      });
      expect(result.use.status).toBe("weakened");
    }
    expect(roller).toHaveBeenCalledTimes(2);
  });

  it("caps defense-target Weaken loss at remaining purchased ranks across sources", () => {
    const defenseTarget = {
      ...targetCharacter,
      defenses: { ...targetCharacter.defenses, esquiva: 2 },
    };
    const state = applySessionEvent(createSessionState(), {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "legacy-defense-weaken",
        participantId: "villain-1",
        traitId: "esquiva",
        points: 1,
        maximum: 5,
        source: "power:legacy:effect:enfraquecer",
      },
    }).state;
    const result = executePowerAttackWithWeakenOutcome(
      createStartedEncounter(),
      state,
      { ...request(), traitId: "esquiva", targetCharacter: defenseTarget },
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(1),
    );

    expect(result.kind).toBe("resolved");
    if (result.kind === "resolved") {
      expect(result.use).toMatchObject({
        status: "weakened",
        lostPoints: 1,
        weakenedTrait: { traitId: "esquiva", points: 1, maximum: 5 },
      });
      expect(
        result.use.session.participants["villain-1"]?.weakenedTraits,
      ).toHaveLength(2);
    }
  });

  it("keeps the per-source defense Weaken cap when target ID casing changes", () => {
    const defenseTarget = {
      ...targetCharacter,
      defenses: { ...targetCharacter.defenses, esquiva: 10 },
    };
    const lowerCasePower: Power = {
      ...power,
      effectOptions: {
        enfraquecer: {
          enfraquecerResistencia: "fortitude",
          enfraquecerAlvo: "esquiva",
        },
      },
    };
    const firstBaseRequest = request({
      traitId: "esquiva",
      targetCharacter: defenseTarget,
    });
    const firstRequest: PowerAttackWithWeakenRequest = {
      ...firstBaseRequest,
      use: { ...firstBaseRequest.use, power: lowerCasePower },
    };
    const first = executePowerAttackWithWeakenOutcome(
      createStartedEncounter(),
      createSessionState(),
      firstRequest,
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(1),
    );

    expect(first.kind).toBe("resolved");
    if (first.kind !== "resolved") return;
    expect(first.use.lostPoints).toBe(5);

    const upperCasePower: Power = {
      ...lowerCasePower,
      effectOptions: {
        enfraquecer: {
          enfraquecerResistencia: "fortitude",
          enfraquecerAlvo: "ESQUIVA",
        },
      },
    };
    const secondBaseRequest = request({
      traitId: "ESQUIVA",
      targetCharacter: defenseTarget,
    });
    const secondRequest: PowerAttackWithWeakenRequest = {
      ...secondBaseRequest,
      use: { ...secondBaseRequest.use, power: upperCasePower },
    };
    const second = executePowerAttackWithWeakenOutcome(
      createStartedEncounter(),
      first.use.session,
      secondRequest,
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(1),
    );

    expect(second.kind).toBe("resolved");
    if (second.kind !== "resolved") return;
    expect(second.use).toMatchObject({
      status: "capped",
      lostPoints: 0,
      weakenedTrait: {
        traitId: "esquiva",
        points: 5,
        maximum: 5,
      },
    });
    expect(
      second.use.session.participants["villain-1"]?.weakenedTraits,
    ).toHaveLength(1);
  });

  it("caps per-source defense Weaken across pre-existing mixed-case ledger entries", () => {
    const defenseTarget = {
      ...targetCharacter,
      defenses: { ...targetCharacter.defenses, esquiva: 10 },
    };
    const source = `power:${power.id}:effect:${effect.id}`;
    const lowerCaseTrait = {
      id: `${source}:trait:esquiva`,
      participantId: "villain-1",
      traitId: "esquiva",
      points: 3,
      maximum: 5,
      source,
    };
    const upperCaseTrait = {
      ...lowerCaseTrait,
      id: `${source}:trait:ESQUIVA`,
      traitId: "ESQUIVA",
      points: 1,
    };
    const legacyState = applySessionEvent(
      applySessionEvent(createSessionState(), {
        type: "apply-weakened-trait",
        weakenedTrait: lowerCaseTrait,
      }).state,
      { type: "apply-weakened-trait", weakenedTrait: upperCaseTrait },
    ).state;
    const selectedPower: Power = {
      ...power,
      effectOptions: {
        enfraquecer: {
          enfraquecerResistencia: "fortitude",
          enfraquecerAlvo: "ESQUIVA",
        },
      },
    };
    const firstBaseRequest = request({
      traitId: "ESQUIVA",
      targetCharacter: defenseTarget,
    });
    const firstRequest: PowerAttackWithWeakenRequest = {
      ...firstBaseRequest,
      use: { ...firstBaseRequest.use, power: selectedPower },
    };
    const first = executePowerAttackWithWeakenOutcome(
      createStartedEncounter(),
      legacyState,
      firstRequest,
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(1),
    );

    expect(first.kind).toBe("resolved");
    if (first.kind !== "resolved") return;
    expect(first.use).toMatchObject({ status: "weakened", lostPoints: 1 });
    expect(
      getWeakenedTraitPoints(first.use.session, "villain-1", "esquiva"),
    ).toBe(5);
    const firstLedger =
      first.use.session.participants["villain-1"]?.weakenedTraits ?? [];
    expect(
      firstLedger
        .filter((trait) => trait.source === source)
        .reduce((total, trait) => total + trait.points, 0),
    ).toBe(5);

    const secondBaseRequest = request({
      traitId: "esquiva",
      targetCharacter: defenseTarget,
    });
    const secondRequest: PowerAttackWithWeakenRequest = {
      ...secondBaseRequest,
      use: { ...secondBaseRequest.use, power },
    };
    const second = executePowerAttackWithWeakenOutcome(
      createStartedEncounter(),
      first.use.session,
      secondRequest,
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(1),
    );

    expect(second.kind).toBe("resolved");
    if (second.kind !== "resolved") return;
    expect(second.use).toMatchObject({ status: "capped", lostPoints: 0 });
    expect(
      getWeakenedTraitPoints(second.use.session, "villain-1", "esquiva"),
    ).toBe(5);
    expect(
      (second.use.session.participants["villain-1"]?.weakenedTraits ?? [])
        .filter((trait) => trait.source === source)
        .reduce((total, trait) => total + trait.points, 0),
    ).toBe(5);
  });

  it("detects an absent Will for Alternate Resistance", () => {
    const roller = vi.fn(() => 15);
    const result = executePowerAttackWithWeakenOutcome(
      createStartedEncounter(),
      sessionWithAbsentAbilities(["PRE"]),
      {
        ...request(),
        use: { ...request().use, power: willResistancePower },
        targetCharacter,
      },
      roller,
    );

    expect(result.kind).toBe("automatic-failure");
    if (result.kind === "automatic-failure") {
      expect(result.absentAbilities).toEqual(["PRE"]);
      expect(result.savingThrow.save).toBe("vontade");
      expect(result.consequence).toBe("not-applied");
    }
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("exposes the reusable post-hit Weaken resolver", () => {
    const weakenRequest = request();
    const session = createSessionState();
    const attack = executePowerAttack(
      createStartedEncounter(),
      weakenRequest.use,
      () => 15,
      session,
    );

    const result = resolvePowerWeakenAfterHit({
      attack,
      request: weakenRequest,
      session,
      resistanceDifficultyBonus: 0,
      rollD20: () => 12,
    });

    expect(result.status).toBe("weakened");
    expect(result.resistance.request.difficulty.value).toBe(15);
    expect(result.lostPoints).toBe(3);
  });

  it("uses an explicit composition rank for resistance and loss", () => {
    const result = executePowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({ effectRank: 3 }),
      vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(1),
    );

    expect(result.resistance?.request.difficulty).toEqual({
      label: "CD de Enfraquecer",
      value: 13,
      kind: "cd",
    });
    expect(result.weakenedTrait).toMatchObject({
      maximum: 3,
      points: 3,
    });
  });

  it("exposes a Secondary Weaken request and schedule after a hit", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(12);

    const result = executePowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      secondaryRequest(),
      rollD20,
    );

    expect(result.secondaryEffect).toMatchObject({
      initialTurnKey: "1:hero-1",
      traitId: "forca",
    });
    expect(result.secondaryEffectSchedule).toMatchObject({
      kind: "weaken",
      dueTurnKey: "2:hero-1",
    });
    expect(result.secondaryEffectSchedule?.request).toBe(
      result.secondaryEffect,
    );
  });

  it("does not expose a Secondary Weaken schedule after a miss", () => {
    const result = executePowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      secondaryRequest(),
      () => 1,
    );

    expect(result.secondaryEffect).toBeUndefined();
    expect(result.secondaryEffectSchedule).toBeUndefined();
  });

  it("preserves the full Weaken request in a Homing retry after a miss", () => {
    const result = executePowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      homingWeakenRequest(),
      vi.fn().mockReturnValueOnce(1),
    );

    expect(result.homing).toMatchObject({
      use: homingWeakenRequest(),
      attemptsRemaining: 1,
      nextTurnKey: "2:hero-1",
    });
    expect(result.status).toBe("miss");
    expect(result.resistance).toBeNull();
  });

  it("re-runs Weaken resistance and the trait ledger when a Homing retry hits", () => {
    const result = executeHomingPowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      specializedHomingWeakenRequest(),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(12),
    );

    expect(result.attack.execution.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "free",
    });
    expect(result.status).toBe("weakened");
    expect(result.resistance?.outcome).toBe("failed");
    expect(result.weakenedTrait).toEqual(
      expect.objectContaining({
        participantId: "villain-1",
        traitId: "forca",
        points: 3,
      }),
    );
    expect(result.homing).toBeUndefined();
  });

  it("carries Secondary Weaken through a Homing hit", () => {
    const result = executeHomingPowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      {
        use: {
          ...homingSecondaryWeakenRequest(),
          recoveryPolicy: "manual",
        },
        attemptsRemaining: 1,
        nextTurnKey: "1:hero-1",
      },
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(12),
    );

    expect(result.secondaryEffect).toBeDefined();
    expect(result.secondaryEffect).toMatchObject({
      recoveryPolicy: "manual",
    });
    expect(result.secondaryEffectSchedule?.dueTurnKey).toBe("2:hero-1");
  });

  it("adds two to Weaken resistance DC at attack degree two", () => {
    const result = executePowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      multiattackRequest(10),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(12),
    );

    expect(result.attack.execution.resolution.check.degree).toBe(2);
    expect(result.resistance?.request.difficulty.value).toBe(17);
  });

  it("adds five to Weaken resistance DC at attack degree three or higher", () => {
    const result = executePowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      multiattackRequest(9),
      vi.fn().mockReturnValueOnce(19).mockReturnValueOnce(12),
    );

    expect(result.attack.execution.resolution.check.degree).toBe(3);
    expect(result.resistance?.request.difficulty.value).toBe(20);
  });

  it("decrements the specialized Homing budget after another miss", () => {
    const current = specializedHomingWeakenRequest();
    const requestWithTwoAttempts: PowerHomingWeakenRequest = {
      ...current,
      use: {
        ...current.use,
        use: {
          ...current.use.use,
          power: homingWeakenPowerWithTwoApplications,
        },
      },
      attemptsRemaining: 2,
    };

    const result = executeHomingPowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      requestWithTwoAttempts,
      vi.fn().mockReturnValueOnce(1),
    );

    expect(result.homing).toMatchObject({
      attemptsRemaining: 1,
      nextTurnKey: "2:hero-1",
    });
    expect(result.status).toBe("miss");
  });

  it("rejects a Homing Weaken retry outside its turn before rolling", () => {
    const roller = vi.fn(() => 15);

    expect(() =>
      executeHomingPowerAttackWithWeaken(
        createStartedEncounter(),
        createSessionState(),
        { ...specializedHomingWeakenRequest(), nextTurnKey: "2:hero-1" },
        roller,
      ),
    ).toThrow("homing retry turn key does not match encounter turn");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects a Homing Weaken budget above configured applications", () => {
    const roller = vi.fn(() => 15);

    expect(() =>
      executeHomingPowerAttackWithWeaken(
        createStartedEncounter(),
        createSessionState(),
        { ...specializedHomingWeakenRequest(), attemptsRemaining: 2 },
        roller,
      ),
    ).toThrow("homing attempts remaining exceed configured applications");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects a specialized Homing Weaken retry after its lock is broken", () => {
    const roller = vi.fn(() => 15);
    const current = specializedHomingWeakenRequest();
    const brokenRequest: PowerHomingWeakenRequest = {
      ...current,
      use: {
        ...current.use,
        use: {
          ...current.use.use,
          rule: { ...current.use.use.rule, homingBreakReason: "countered" },
        },
      },
    };

    expect(() =>
      executeHomingPowerAttackWithWeaken(
        createStartedEncounter(),
        createSessionState(),
        brokenRequest,
        roller,
      ),
    ).toThrow("homing retry lock is no longer valid");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects an insubstantial target before attacking without Affects Insubstantial", () => {
    const encounter = createStartedEncounter();
    const before = structuredClone(encounter);
    const rollD20 = vi.fn(() => 10);

    expect(() =>
      executePowerAttackWithWeaken(
        encounter,
        createSessionState(),
        request({ targetIsInsubstantial: true }),
        rollD20,
      ),
    ).toThrow("weaken insubstantial target requires afeta-intangivel");
    expect(rollD20).not.toHaveBeenCalled();
    expect(encounter).toEqual(before);
  });

  it("uses half the rank against an insubstantial target at Affects Insubstantial rank 1", () => {
    const result = executePowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        use: {
          ...request().use,
          power: affectsInsubstantialPower,
        },
        targetIsInsubstantial: true,
      }),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(1),
    );

    expect(result.resistance?.request.difficulty).toMatchObject({
      value: 12,
    });
    expect(result.weakenedTrait?.maximum).toBe(2);
  });

  it("rejects alternate Will resistance before attacking without its extra", () => {
    const encounter = createStartedEncounter();
    const before = structuredClone(encounter);
    const rollD20 = vi.fn(() => 10);

    expect(() =>
      executePowerAttackWithWeaken(
        encounter,
        createSessionState(),
        request({
          use: {
            ...request().use,
            power: willWithoutAlternateResistancePower,
          },
        }),
        rollD20,
      ),
    ).toThrow("weaken alternate resistance requires resistencia-alternativa");
    expect(rollD20).not.toHaveBeenCalled();
    expect(encounter).toEqual(before);
  });

  it("uses Alternate Resistance for Will without changing the Weaken DC", () => {
    const result = executePowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        use: {
          ...request().use,
          power: willResistancePower,
        },
      }),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12),
    );

    expect(result.resistance?.request.save).toBe("vontade");
    expect(result.resistance?.request.difficulty).toEqual({
      label: "CD de Enfraquecer",
      value: 15,
      kind: "cd",
    });
  });

  it("requires a hit before rolling the resistance check", () => {
    const rollD20 = vi.fn(() => 1);

    const result = executePowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request(),
      rollD20,
    );

    expect(result.status).toBe("miss");
    expect(result.resistance).toBeNull();
    expect(result.session).toEqual(createSessionState());
    expect(rollD20).toHaveBeenCalledTimes(1);
  });

  it("rejects an invalid recovery policy before rolling", () => {
    const rollD20 = vi.fn(() => 10);

    expect(() =>
      executePowerAttackWithWeaken(
        createStartedEncounter(),
        createSessionState(),
        request({ recoveryPolicy: "repair" } as never),
        rollD20,
      ),
    ).toThrow("weaken recovery policy is invalid");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("records the failed resistance margin up to the power rank", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12);

    const result = executePowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request(),
      rollD20,
    );

    expect(result.status).toBe("weakened");
    expect(result.resistance?.request.save).toBe("fortitude");
    expect(result.resistance?.request.difficulty).toEqual({
      label: "CD de Enfraquecer",
      value: 15,
      kind: "cd",
    });
    expect(result.lostPoints).toBe(3);
    expect(result.weakenedTrait).toEqual({
      id: "power:power-weaken-1:effect:enfraquecer:trait:forca",
      participantId: "villain-1",
      traitId: "forca",
      points: 3,
      maximum: 5,
      source: "power:power-weaken-1:effect:enfraquecer",
      descriptors: ["sombrio"],
    });
    expect(result.events).toEqual([
      {
        type: "apply-weakened-trait",
        weakenedTrait: result.weakenedTrait,
      },
    ]);
  });

  it("does not record points when the target resists", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(20);

    const result = executePowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request(),
      rollD20,
    );

    expect(result.status).toBe("resisted");
    expect(result.lostPoints).toBe(0);
    expect(result.weakenedTrait).toBeNull();
    expect(result.events).toEqual([]);
  });

  it("accumulates repeated failures without exceeding the rank", () => {
    const first = executePowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request(),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12),
    );
    const second = executePowerAttackWithWeaken(
      createStartedEncounter(),
      first.session,
      request(),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(10),
    );

    expect(second.status).toBe("weakened");
    expect(second.lostPoints).toBe(2);
    expect(second.weakenedTrait?.points).toBe(5);
  });

  it("reports a cap without changing the ledger", () => {
    const first = executePowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request(),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(10),
    );
    const before = structuredClone(first.session);
    const second = executePowerAttackWithWeaken(
      createStartedEncounter(),
      first.session,
      request(),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(1),
    );

    expect(second.status).toBe("capped");
    expect(second.lostPoints).toBe(0);
    expect(second.events).toEqual([]);
    expect(second.session).toEqual(before);
  });

  it("marks the weakened trait as incurable when the power has Incurable", () => {
    const result = executePowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        use: {
          ...request().use,
          power: incurablePower,
        },
      }),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12),
    );

    expect(result.weakenedTrait).toEqual(
      expect.objectContaining({ incurable: true }),
    );
  });

  it("rejects an object target without Affects Objects before rolling", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12);

    expect(() =>
      executePowerAttackWithWeaken(
        createStartedEncounter(),
        createObjectSession(),
        request(),
        rollD20,
      ),
    ).toThrow("power weaken requires afeta-objetos for object target");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("weakens an object with Affects Objects", () => {
    const result = executePowerAttackWithWeaken(
      createStartedEncounter(),
      createObjectSession(),
      request({
        use: {
          ...request().use,
          power: affectsObjectsPower,
        },
        recoveryPolicy: "manual",
      }),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12),
    );

    expect(result.status).toBe("weakened");
    expect(result.weakenedTrait).toEqual(
      expect.objectContaining({
        participantId: "villain-1",
        points: 3,
        recoveryPolicy: "manual",
      }),
    );
  });

  it("allows an object-only Weaken against an object", () => {
    const result = executePowerAttackWithWeaken(
      createStartedEncounter(),
      createObjectSession(),
      request({
        use: {
          ...request().use,
          power: affectsOnlyObjectsPower,
        },
      }),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12),
    );

    expect(result.status).toBe("weakened");
  });

  it("rejects an object-only Weaken against a character before rolling", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12);

    expect(() =>
      executePowerAttackWithWeaken(
        createStartedEncounter(),
        createSessionState(),
        request({
          use: {
            ...request().use,
            power: affectsOnlyObjectsPower,
          },
        }),
        rollD20,
      ),
    ).toThrow("power weaken affects only objects");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("marks the initial loss as an active Progressive Weaken", () => {
    const result = executePowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        use: {
          ...request().use,
          power: progressivePower,
        },
      }),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12),
    );

    expect(result.weakenedTrait).toEqual(
      expect.objectContaining({ points: 3, progressive: true }),
    );
    expect(result.progressiveWeakenSchedule).toMatchObject({
      initialTurnKey: "1:hero-1",
      dueTurnKey: "1:villain-1",
      request: {
        actorId: "hero-1",
        targetId: "villain-1",
        effectId: "enfraquecer",
        traitId: "forca",
      },
    });
  });

  it("adds another loss on a failed Progressive Weaken save", () => {
    const initial = executePowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        use: {
          ...request().use,
          power: progressivePower,
        },
        recoveryPolicy: "manual",
      }),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12),
    );

    const result = executeProgressivePowerWeaken(
      initial.session,
      progressiveRequest(),
      () => 10,
    );

    expect(result.status).toBe("progressed");
    expect(result.lostPoints).toBe(2);
    expect(result.weakenedTrait).toEqual(
      expect.objectContaining({
        points: 5,
        progressive: true,
        recoveryPolicy: "manual",
      }),
    );
  });

  it("stops Progressive Weaken after a successful save without restoring points", () => {
    const initial = executePowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        use: {
          ...request().use,
          power: progressivePower,
        },
      }),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12),
    );

    const result = executeProgressivePowerWeaken(
      initial.session,
      progressiveRequest(),
      () => 20,
    );

    expect(result.status).toBe("ended");
    expect(result.lostPoints).toBe(0);
    expect(result.weakenedTrait).toEqual({
      id: "power:power-progressive-weaken-1:effect:enfraquecer:trait:forca",
      participantId: "villain-1",
      traitId: "forca",
      points: 3,
      maximum: 5,
      source: "power:power-progressive-weaken-1:effect:enfraquecer",
      descriptors: ["sombrio"],
    });
  });

  it("applies the source cap to a legacy defense ledger ID using source metadata", () => {
    const defenseTarget = {
      ...targetCharacter,
      defenses: { ...targetCharacter.defenses, esquiva: 10 },
    };
    const source = `power:${power.id}:effect:${effect.id}`;
    const state = applySessionEvent(createSessionState(), {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "legacy-weakened-esquiva",
        participantId: "villain-1",
        traitId: "ESQUIVA",
        points: 4,
        maximum: 5,
        source,
      },
    }).state;
    const selectedPower: Power = {
      ...power,
      effectOptions: {
        enfraquecer: {
          enfraquecerResistencia: "fortitude",
          enfraquecerAlvo: "esquiva",
        },
      },
    };
    const baseRequest = request({
      traitId: "esquiva",
      targetCharacter: defenseTarget,
    });
    const selectedRequest: PowerAttackWithWeakenRequest = {
      ...baseRequest,
      use: { ...baseRequest.use, power: selectedPower },
    };
    const result = executePowerAttackWithWeakenOutcome(
      createStartedEncounter(),
      state,
      selectedRequest,
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(1),
    );

    expect(result.kind).toBe("resolved");
    if (result.kind !== "resolved") return;
    expect(result.use.lostPoints).toBe(1);
    expect(
      getWeakenedTraitPoints(result.use.session, "villain-1", "esquiva"),
    ).toBe(5);
    expect(
      result.use.session.participants["villain-1"]?.weakenedTraits
        ?.filter((trait) => trait.source === source)
        .reduce((total, trait) => total + trait.points, 0),
    ).toBe(5);
  });
});

it.each([true, false])("uses Second Chance on a matching approved resistance: %s", (matches) => {
  const state = createStartedEncounter();
  const linked = { ...state, participants: { ...state.participants, "villain-1": {
    ...state.participants["villain-1"], characterId: "ficha", userId: "owner",
  } } };
  const focus = { kind: "effect", effectId: "enfraquecer", descriptor: "shadow" } as const;
  const defender = { ...targetCharacter, id: "ficha", userId: "owner", advantages: [{
    id: "sc-1", advantageId: "segunda_chance", ranks: 1, secondChanceFocuses: [focus],
  }] };
  const approved = setEncounterSecondChanceApproval(linked, "villain-1", defender, focus, true);
  const base = request();
  const roll = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(7).mockReturnValueOnce(20);
  const r = executePowerAttackWithWeaken(approved, createSessionState(), {
    ...base, targetCharacter: defender, use: {
      ...base.use, power: { ...base.use.power, descriptors: [matches ? "shadow" : "wind"] },
    },
  }, roll);
  expect(r.resistance?.outcome).toBe(matches ? "resisted" : "failed");
  expect(roll).toHaveBeenCalledTimes(matches ? 3 : 2);
});
