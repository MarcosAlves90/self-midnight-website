import { setPersonalForm } from "./personal-form-session";
import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import {
  applySessionEvent,
  createSessionState,
  type TemporaryModifier,
} from "../../session-state";
import type { Effect, ModifierInstance, Power } from "../../powers";
import {
  executeHomingPowerAttackWithDamageResistance,
  executePowerAttackWithDamageResistance,
  type PowerHomingDamageResistanceRequest,
  type SecondaryDamageResistanceRequest,
  type PowerAttackWithDamageResistanceRequest,
} from "./execute-power-attack-damage-resistance";
import { executeSecondaryPowerAttackWithDamageResistance } from "./execute-secondary-power-attack-damage-resistance";

const effect: Effect = {
  id: "dano",
  name: "Dano",
  baseCost: 1,
  description: "Dano físico",
  category: "ataque",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const power: Power = {
  id: "power-1",
  name: "Rajada",
  effects: [effect],
  rank: 5,
  descriptors: [],
  modifiers: [],
};

const multiattackDamagePower: Power = {
  ...power,
  id: "power-multiattack-damage-1",
  modifiers: [
    {
      id: "multiattack-damage-1",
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

const diseasePower: Power = {
  ...power,
  id: "power-disease-1",
  name: "Febre",
  descriptors: ["doença"],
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
        appliesTo: ["dano"],
        description: "Não pode ser removido por Cura.",
      },
    } satisfies ModifierInstance,
  ],
};

const reversibleDamagePower: Power = {
  ...power,
  id: "power-reversible-damage-1",
  modifiers: [
    {
      id: "reversible-damage-1",
      modifierId: "reversivel",
      modifier: {
        id: "reversivel",
        name: "Reversível",
        type: "extra",
        costPerRank: 1,
        isFlat: true,
        appliesTo: ["dano"],
        description: "Remove o dano à vontade.",
      },
    } satisfies ModifierInstance,
  ],
};

const secondaryPower: Power = {
  ...power,
  id: "power-secondary-1",
  modifiers: [
    {
      id: "secondary-1",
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

const homingDamagePower: Power = {
  ...power,
  id: "power-homing-damage-1",
  name: "Rajada teleguiada",
  effects: [{ ...effect, range: "distancia" }],
  modifiers: [
    {
      id: "homing-damage-1",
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

const homingSecondaryDamagePower: Power = {
  ...homingDamagePower,
  id: "power-homing-secondary-damage-1",
  modifiers: [...homingDamagePower.modifiers, secondaryPower.modifiers[0]],
};

const homingDamagePowerWithTwoApplications: Power = {
  ...homingDamagePower,
  id: "power-homing-damage-2",
  modifiers: [
    ...homingDamagePower.modifiers,
    {
      id: "homing-damage-2",
      modifierId: "teleguiado",
      modifier: homingDamagePower.modifiers[0].modifier,
    } satisfies ModifierInstance,
  ],
};

const cureDiseaseBonus: TemporaryModifier = {
  id: "cure:disease-poison:villain-1:1",
  participantId: "villain-1",
  label: "Cura contra doença e veneno",
  value: 5,
  appliesTo: ["salvamento"],
  appliesToDescriptors: ["doença", "veneno"],
  consumption: "next-applicable-check",
  source: "cure:disease-poison",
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

function createSessionWithIncapacitatedTarget() {
  return applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: "incapacitated:villain-1",
      participantId: "villain-1",
      conditionId: "incapacitado",
      label: "Incapacitado",
      components: ["condition"],
      source: "damage-resistance",
      duration: { kind: "until-recovery" },
    },
  }).state;
}

function createSessionWithMoribundTarget() {
  return applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: "moribund:villain-1",
      participantId: "villain-1",
      conditionId: "moribundo",
      label: "Moribundo",
      components: ["condition"],
      source: "damage-resistance",
      duration: { kind: "until-recovery" },
    },
  }).state;
}

function createSessionWithCureDiseaseBonus() {
  return applySessionEvent(createSessionState(), {
    type: "apply-temporary-modifier",
    modifier: cureDiseaseBonus,
  }).state;
}

function request(): PowerAttackWithDamageResistanceRequest {
  return {
    use: {
      power,
      actorId: "hero-1",
      targetId: "villain-1",
      rule: { effectId: "dano", actionType: "standard" },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
    },
    resistanceModifiers: [{ label: "Resistência", value: 5 }],
  };
}

function multiattackDamageRequest(
  targetDefenseValue: number,
): PowerAttackWithDamageResistanceRequest {
  const current = request();
  return {
    ...current,
    use: {
      ...current.use,
      power: multiattackDamagePower,
      targetDefense: {
        ...current.use.targetDefense,
        value: targetDefenseValue,
      },
    },
  };
}

function defenselessCriticalRequest(): PowerAttackWithDamageResistanceRequest {
  const current = request();
  return {
    ...current,
    use: {
      ...current.use,
      targetDefense: {
        label: "Esquiva",
        value: 0,
        kind: "defesa",
        defenseless: true,
      },
    },
    criticalEffect: "increased-effect",
  };
}

function diseaseRequest(): PowerAttackWithDamageResistanceRequest {
  const current = request();
  return {
    ...current,
    use: { ...current.use, power: diseasePower },
  };
}

function secondaryRequest(): SecondaryDamageResistanceRequest {
  return {
    ...request(),
    use: { ...request().use, power: secondaryPower },
    initialTurnKey: "1:hero-1",
  };
}

function homingDamageRequest(): PowerAttackWithDamageResistanceRequest {
  const current = request();
  return {
    ...current,
    use: {
      ...current.use,
      power: homingDamagePower,
      rule: { effectId: "dano", actionType: "standard" },
    },
  };
}

function specializedHomingRequest(): PowerHomingDamageResistanceRequest {
  return {
    use: homingDamageRequest(),
    attemptsRemaining: 1,
    nextTurnKey: "1:hero-1",
  };
}

function specializedHomingSecondaryRequest(): PowerHomingDamageResistanceRequest {
  const current = specializedHomingRequest();
  return {
    ...current,
    use: {
      ...current.use,
      use: { ...current.use.use, power: homingSecondaryDamagePower },
    },
  };
}

function recordReactionTrigger(
  encounter: ReturnType<typeof createStartedEncounter>,
  trigger: { id: string; kind: string; participantId: string },
) {
  return applyEncounterEvent(encounter, {
    type: "record-reaction-trigger",
    trigger,
  }).state;
}

describe("executePowerAttackWithDamageResistance", () => {
  it("preserves the full Damage request in a Homing retry after a miss", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      homingDamageRequest(),
      vi.fn().mockReturnValueOnce(1),
    );

    expect(result.homing).toMatchObject({
      use: homingDamageRequest(),
      attemptsRemaining: 1,
      nextTurnKey: "2:hero-1",
    });
    expect(result.resistance).toBeNull();
    expect(result.consequence).toBeNull();
  });

  it("does not propagate an effective 20 to the next real Homing Damage roll", () => {
    let state = createStartedEncounter();
    const original = homingDamageRequest();
    const request = { ...original, use: {
      ...original.use, targetDefense: { ...original.use.targetDefense, value: 31 },
      attackRollSource: "ultimate-effort" as const,
    } };
    const roll = vi.fn().mockReturnValue(5);
    const initial = executePowerAttackWithDamageResistance(state, createSessionState(), request, roll);
    expect(initial.attack.execution.resolution.check.request.rollSource).toBe("ultimate-effort");
    expect(initial.attack.execution.resolution.outcome).toBe("miss");
    expect(initial.homing?.use.use.attackRollSource).toBeUndefined();
    expect(roll).not.toHaveBeenCalled();
    state = applyEncounterEvent(initial.encounter, { type: "advance-turn" }).state;
    state = applyEncounterEvent(state, { type: "advance-turn" }).state;
    const stored = initial.homing!;
    const retry = executeHomingPowerAttackWithDamageResistance(state, initial.session, {
      ...stored, use: { ...stored.use, use: { ...stored.use.use, attackRollSource: "ultimate-effort" } },
    }, roll);
    expect(roll).toHaveBeenCalledTimes(1);
    expect(retry.attack.execution.resolution.check.request).toMatchObject({ d20: 5 });
    expect(retry.attack.execution.resolution.check.request.rollSource).toBeUndefined();
  });

  it("re-runs Damage Resistance and consequences when a Homing retry hits", () => {
    const result = executeHomingPowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      specializedHomingRequest(),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9),
    );

    expect(result.attack.execution.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "free",
    });
    expect(result.resistance?.outcome).toBe("failed");
    expect(result.consequence).not.toBeNull();
    expect(result.homing).toBeUndefined();
  });

  it("exposes the Secondary Damage schedule when a Homing retry hits", () => {
    const result = executeHomingPowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      specializedHomingSecondaryRequest(),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9),
    );

    expect(result.secondaryEffect).toBeDefined();
    expect(result.secondaryEffectSchedule).toMatchObject({
      kind: "damage",
      dueTurnKey: "2:hero-1",
    });
  });

  it("decrements the specialized Homing budget after another miss", () => {
    const requestWithTwoAttempts: PowerHomingDamageResistanceRequest = {
      ...specializedHomingRequest(),
      use: {
        ...specializedHomingRequest().use,
        use: {
          ...specializedHomingRequest().use.use,
          power: homingDamagePowerWithTwoApplications,
        },
      },
      attemptsRemaining: 2,
    };

    const result = executeHomingPowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      requestWithTwoAttempts,
      vi.fn().mockReturnValueOnce(1),
    );

    expect(result.homing).toMatchObject({
      attemptsRemaining: 1,
      nextTurnKey: "2:hero-1",
    });
    expect(result.resistance).toBeNull();
  });

  it("rejects a specialized Homing retry outside its turn before rolling", () => {
    const roller = vi.fn(() => 15);

    expect(() =>
      executeHomingPowerAttackWithDamageResistance(
        createStartedEncounter(),
        createSessionState(),
        { ...specializedHomingRequest(), nextTurnKey: "2:hero-1" },
        roller,
      ),
    ).toThrow("homing retry turn key does not match encounter turn");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects a specialized Homing budget above configured applications", () => {
    const roller = vi.fn(() => 15);

    expect(() =>
      executeHomingPowerAttackWithDamageResistance(
        createStartedEncounter(),
        createSessionState(),
        { ...specializedHomingRequest(), attemptsRemaining: 2 },
        roller,
      ),
    ).toThrow("homing attempts remaining exceed configured applications");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects a specialized Homing Damage retry after its lock is broken", () => {
    const roller = vi.fn(() => 15);
    const current = specializedHomingRequest();
    const brokenRequest: PowerHomingDamageResistanceRequest = {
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
      executeHomingPowerAttackWithDamageResistance(
        createStartedEncounter(),
        createSessionState(),
        brokenRequest,
        roller,
      ),
    ).toThrow("homing retry lock is no longer valid");
    expect(roller).not.toHaveBeenCalled();
  });

  it("emits a secondary resistance request after a hit", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      {
        ...request(),
        use: { ...request().use, power: secondaryPower },
      },
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(20),
    );

    expect(result.attack.execution.resolution.outcome).toBe("hit");
    expect(result.secondaryEffect).toMatchObject({
      use: { power: secondaryPower, actorId: "hero-1", targetId: "villain-1" },
      initialTurnKey: "1:hero-1",
    });
    expect(result.secondaryEffectSchedule).toMatchObject({
      kind: "damage",
      dueTurnKey: "2:hero-1",
    });
    expect(result.secondaryEffectSchedule?.request).toBe(
      result.secondaryEffect,
    );
  });

  it("does not emit a secondary request after a miss", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      {
        ...request(),
        use: { ...request().use, power: secondaryPower },
      },
      vi.fn().mockReturnValueOnce(1),
    );

    expect(result.attack.execution.resolution.outcome).toBe("miss");
    expect(result.secondaryEffect).toBeUndefined();
    expect(result.secondaryEffectSchedule).toBeUndefined();
  });

  it("derives the damage resistance save after a hit", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9);

    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      request(),
      rollD20,
    );

    expect(rollD20).toHaveBeenCalledTimes(2);
    expect(result.attack.execution.resolution.outcome).toBe("hit");
    expect(result.resistance?.request.save).toBe("resistencia");
    expect(result.resistance?.request.difficulty).toEqual({
      label: "CD de Resistência",
      value: 20,
      kind: "cd",
    });
    expect(result.resistance?.outcome).toBe("failed");
    expect(result.consequence?.degree).toBe(2);
    expect(result.session.participants["villain-1"].conditions).toMatchObject([
      { conditionId: "tonto", duration: { kind: "turns", remaining: 1 } },
    ]);
    expect(
      result.attack.execution.encounter.actionsByParticipant["hero-1"].standard,
    ).toBe(0);
    expect(result.moribundFortitude).toBeNull();
  });

  it("adds two to Damage resistance DC at attack degree two", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      multiattackDamageRequest(10),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9),
    );

    expect(result.attack.execution.resolution.check.degree).toBe(2);
    expect(result.resistance?.request.difficulty.value).toBe(22);
  });

  it("adds five to Damage resistance DC at attack degree three or higher", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      multiattackDamageRequest(9),
      vi.fn().mockReturnValueOnce(19).mockReturnValueOnce(9),
    );

    expect(result.attack.execution.resolution.check.degree).toBe(3);
    expect(result.resistance?.request.difficulty.value).toBe(25);
  });

  it("does not add a Multiattack bonus at attack degree one", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      multiattackDamageRequest(10),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(9),
    );

    expect(result.attack.execution.resolution.check.degree).toBe(1);
    expect(result.resistance?.request.difficulty.value).toBe(20);
  });

  it("records a damaged occurrence when resistance fails", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      { ...request(), damageReactionTriggerId: "damage-1" },
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9),
    );

    expect(result.emittedReactionTrigger).toEqual({
      id: "damage-1",
      kind: "damaged",
      participantId: "villain-1",
      sourceParticipantId: "hero-1",
    });
    expect(result.encounter.reactionTriggersById).toEqual({
      "damage-1": {
        id: "damage-1",
        kind: "damaged",
        participantId: "villain-1",
        sourceParticipantId: "hero-1",
      },
    });
  });

  it("does not record damage when the attack misses", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      { ...request(), damageReactionTriggerId: "damage-1" },
      vi.fn().mockReturnValueOnce(10),
    );

    expect(result.emittedReactionTrigger).toBeUndefined();
    expect(result.encounter.reactionTriggersById).toBeUndefined();
  });

  it("does not record damage when resistance succeeds", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      { ...request(), damageReactionTriggerId: "damage-1" },
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(15),
    );

    expect(result.resistance?.outcome).toBe("resisted");
    expect(result.emittedReactionTrigger).toBeUndefined();
    expect(result.encounter.reactionTriggersById).toBeUndefined();
  });

  it("marks damage consequences as Incurable when the power has Incurable", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      {
        ...request(),
        use: { ...request().use, power: incurablePower },
      },
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9),
    );

    expect(result.session.participants["villain-1"].conditions).toEqual([
      expect.objectContaining({ incurable: true }),
    ]);
    expect(result.session.participants["villain-1"].temporaryModifiers).toEqual(
      [expect.objectContaining({ incurable: true })],
    );
  });

  it("preserves the originating effect for Reversible damage consequences", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      {
        ...request(),
        use: { ...request().use, power: reversibleDamagePower },
      },
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9),
    );

    expect(result.session.participants["villain-1"].conditions).toEqual([
      expect.objectContaining({
        source: "damage-resistance",
        effectSource: "power:power-reversible-damage-1:effect:dano",
      }),
    ]);
    expect(result.session.participants["villain-1"].temporaryModifiers).toEqual(
      [
        expect.objectContaining({
          source: "damage-resistance",
          effectSource: "power:power-reversible-damage-1:effect:dano",
        }),
      ],
    );
  });

  it("rejects an empty damage occurrence id before rolling", () => {
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executePowerAttackWithDamageResistance(
        createStartedEncounter(),
        createSessionState(),
        { ...request(), damageReactionTriggerId: "  " },
        rollD20,
      ),
    ).toThrow("power damage reaction trigger id must not be empty");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects a duplicate damage occurrence after resolving the resistance", () => {
    const encounter = recordReactionTrigger(createStartedEncounter(), {
      id: "damage-1",
      kind: "damaged",
      participantId: "villain-1",
    });

    expect(() =>
      executePowerAttackWithDamageResistance(
        encounter,
        createSessionState(),
        { ...request(), damageReactionTriggerId: "damage-1" },
        vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9),
      ),
    ).toThrow("reaction trigger id is already recorded");
  });

  it("does not roll resistance after a miss", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(1);

    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      request(),
      rollD20,
    );

    expect(rollD20).toHaveBeenCalledTimes(1);
    expect(result.attack.execution.resolution.outcome).toBe("miss");
    expect(result.resistance).toBeNull();
    expect(result.moribundFortitude).toBeNull();
  });

  it("increases damage resistance DC by five for a selected critical effect", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      defenselessCriticalRequest(),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(1),
    );

    expect(result.attack.execution.criticalHit).toBe(true);
    expect(result.resistance?.request.difficulty).toEqual({
      label: "CD de Resistência",
      value: 25,
      kind: "cd",
    });
  });

  it("does not increase damage resistance DC when the attack is not critical", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      { ...request(), criticalEffect: "increased-effect" },
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(1),
    );

    expect(result.attack.execution.criticalHit).toBe(false);
    expect(result.resistance?.request.difficulty).toEqual({
      label: "CD de Resistência",
      value: 20,
      kind: "cd",
    });
  });

  it("runs the immediate Fortitude check when damage creates Moribundo", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(1);
    const rollMoribundFortitude = vi.fn().mockReturnValue(20);
    const currentRequest = {
      ...request(),
      moribundFortitudeModifiers: [],
    };

    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionWithIncapacitatedTarget(),
      currentRequest,
      rollD20,
      rollMoribundFortitude,
    );

    expect(result.consequence?.degree).toBe(3);
    expect(result.moribundFortitude?.status).toBe("stabilized");
    expect(rollD20).toHaveBeenCalledTimes(2);
    expect(rollMoribundFortitude).toHaveBeenCalledTimes(1);
    expect(result.session.participants["villain-1"].conditions).toEqual([]);
  });

  it("propagates immediate Fortitude death when the new Moribundo check fails", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionWithIncapacitatedTarget(),
      { ...request(), moribundFortitudeModifiers: [] },
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(1),
      vi.fn().mockReturnValue(1),
    );

    expect(result.moribundFortitude?.status).toBe("dead");
    expect(result.moribundFortitude?.totalFailureDegrees).toBe(3);
    expect(result.session.participants["villain-1"].conditions).toMatchObject([
      { conditionId: "morto", source: "damage-resistance" },
    ]);
  });

  it("leaves newly created Moribundo pending when the immediate check is omitted", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionWithIncapacitatedTarget(),
      request(),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(1),
    );

    expect(result.moribundFortitude).toBeNull();
    expect(result.session.participants["villain-1"].conditions).toMatchObject([
      { conditionId: "moribundo", source: "damage-resistance" },
    ]);
  });

  it("does not repeat an immediate check when damage advances existing Moribundo to Morto", () => {
    const rollMoribundFortitude = vi.fn().mockReturnValue(20);
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionWithMoribundTarget(),
      { ...request(), moribundFortitudeModifiers: [] },
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(14),
      rollMoribundFortitude,
    );

    expect(result.moribundFortitude).toBeNull();
    expect(rollMoribundFortitude).not.toHaveBeenCalled();
    expect(result.session.participants["villain-1"].conditions).toMatchObject([
      { conditionId: "morto", source: "damage-resistance" },
    ]);
  });

  it("rejects malformed immediate Fortitude inputs before the attack rolls", () => {
    const attackRoller = vi.fn().mockReturnValue(15);

    expect(() =>
      executePowerAttackWithDamageResistance(
        createStartedEncounter(),
        createSessionState(),
        {
          ...request(),
          moribundFortitudeModifiers: "invalid" as unknown as readonly [],
        },
        attackRoller,
      ),
    ).toThrow("moribund fortitude modifiers must be a list");

    expect(attackRoller).not.toHaveBeenCalled();

    expect(() =>
      executePowerAttackWithDamageResistance(
        createStartedEncounter(),
        createSessionState(),
        { ...request(), moribundFortitudeModifiers: [] },
        attackRoller,
        "invalid" as unknown as () => number,
      ),
    ).toThrow("moribund fortitude roller must be a function");
    expect(attackRoller).not.toHaveBeenCalled();
  });

  it("returns a resisted result without consuming another action", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      request(),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(15),
    );

    expect(result.resistance?.outcome).toBe("resisted");
    expect(
      result.attack.execution.encounter.actionsByParticipant["hero-1"],
    ).toEqual({
      standard: 0,
      move: 1,
      free: 1,
    });
  });

  it("automatically includes prior damage penalties in the next resistance", () => {
    const first = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      request(),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9),
    );

    const second = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      first.session,
      request(),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(15),
    );

    expect(second.resistance?.request.modifiers).toEqual([
      { label: "Resistência", value: 5 },
      { label: "Dano: penalidade de Resistência", value: -1 },
    ]);
    expect(second.resistance?.outcome).toBe("failed");
  });

  it("applies and consumes Cure's disease bonus in Damage Resistance", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionWithCureDiseaseBonus(),
      diseaseRequest(),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(10),
    );

    expect(result.resistance?.request.modifiers).toEqual([
      { label: "Resistência", value: 5 },
      { label: "Cura contra doença e veneno", value: 5 },
    ]);
    expect(result.resistance?.outcome).toBe("resisted");
    expect(result.session.participants["villain-1"].temporaryModifiers).toEqual(
      [],
    );
    expect(result.events).toEqual([
      {
        type: "remove-temporary-modifier",
        participantId: "villain-1",
        modifierId: cureDiseaseBonus.id,
      },
    ]);
  });

  it("preserves Cure's bonus for an incompatible Damage descriptor", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionWithCureDiseaseBonus(),
      {
        ...diseaseRequest(),
        use: {
          ...diseaseRequest().use,
          power: { ...power, descriptors: ["mental"] },
        },
      },
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(15),
    );

    expect(result.resistance?.request.modifiers).toEqual([
      { label: "Resistência", value: 5 },
    ]);
    expect(result.session.participants["villain-1"].temporaryModifiers).toEqual(
      [cureDiseaseBonus],
    );
    expect(result.events).toEqual([]);
  });

  it("uses an effective rank override and rejects non-damage effects", () => {
    const overriddenPower = {
      ...power,
      effectOptions: { dano: { rank: 8 } },
    };
    const overriddenRequest = {
      ...request(),
      use: { ...request().use, power: overriddenPower },
    };
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      overriddenRequest,
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(15),
    );
    expect(result.resistance?.request.difficulty.value).toBe(23);

    const roller = vi.fn(() => 15);
    expect(() =>
      executePowerAttackWithDamageResistance(
        createStartedEncounter(),
        createSessionState(),
        {
          ...request(),
          use: {
            ...request().use,
            power: { ...power, effects: [{ ...effect, id: "controle" }] },
            rule: { effectId: "controle", actionType: "standard" },
          },
        },
        roller,
      ),
    ).toThrow("power effect is not damage");
    expect(roller).not.toHaveBeenCalled();
  });

  it("uses a reduced Damage rank for resistance and Secondary", () => {
    const reducedRequest: PowerAttackWithDamageResistanceRequest = {
      ...request(),
      damageRank: 2,
      use: {
        ...request().use,
        power: secondaryPower,
      },
    };

    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      reducedRequest,
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9),
    );

    expect(result.resistance?.request.difficulty).toEqual({
      label: "CD de Resistência",
      value: 17,
      kind: "cd",
    });
    expect(result.secondaryEffect?.damageRank).toBe(2);

    const roller = vi.fn(() => 15);
    expect(() =>
      executePowerAttackWithDamageResistance(
        createStartedEncounter(),
        createSessionState(),
        { ...request(), damageRank: 6 },
        roller,
      ),
    ).toThrow("damage resistance rank");
    expect(roller).not.toHaveBeenCalled();
  });

  it("does not mutate the request or session", () => {
    const currentRequest = request();
    const session = createSessionState();
    const beforeRequest = structuredClone(currentRequest);
    const beforeSession = structuredClone(session);

    executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      session,
      currentRequest,
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(15),
    );

    expect(currentRequest).toEqual(beforeRequest);
    expect(session).toEqual(beforeSession);
  });

  it("resolves the secondary resistance without another attack or action", () => {
    const encounter = createStartedEncounter();
    const afterAnotherParticipantTurn = applyEncounterEvent(encounter, {
      type: "advance-turn",
    }).state;
    const rollD20 = vi.fn(() => 9);

    const result = executeSecondaryPowerAttackWithDamageResistance(
      afterAnotherParticipantTurn,
      createSessionState(),
      secondaryRequest(),
      rollD20,
    );

    expect(result.resistance).toMatchObject({
      request: {
        difficulty: {
          label: "CD de Resistência",
          value: 20,
          kind: "cd",
        },
      },
    });
    expect(rollD20).toHaveBeenCalledTimes(1);
    expect(result.encounter.actionsByParticipant).toEqual(
      afterAnotherParticipantTurn.actionsByParticipant,
    );
  });

  it("uses an explicit reduced rank for a secondary resistance", () => {
    const result = executeSecondaryPowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      { ...secondaryRequest(), damageRank: 2 },
      vi.fn(() => 20),
    );

    expect(result.resistance?.request.difficulty).toEqual({
      label: "CD de Resistência",
      value: 17,
      kind: "cd",
    });
  });
});

it("honors a gaseous target only for confirmed physical damage and consumes no resistance roll on immunity", () => {
  const plain = applySessionEvent(createSessionState(), { type: "register-participant", participantId: "villain-1", kind: "character" }).state;
  const session = setPersonalForm(plain, "villain-1", {
    powerId: "gas", effectId: "intangibilidade", rank: 2, maintainedRound: 1,
  }, 1);
  const incoming = request();
  const roll = vi.fn().mockReturnValue(15);
  const physical = { ...incoming, use: { ...incoming.use, power: { ...incoming.use.power, descriptors: ["Físico"] } } };
  const resolved = executePowerAttackWithDamageResistance(createStartedEncounter(), session, physical, roll);
  expect(resolved.attack.execution.resolution.outcome).toBe("hit");
  expect(resolved.resistance).toBeNull();
  expect(resolved.consequence).toBeNull();
  expect(roll).toHaveBeenCalledTimes(1);
  const mixed = { ...incoming, use: { ...incoming.use, power: { ...incoming.use.power, descriptors: ["Físico", "Energia"] } } };
  expect(() => executePowerAttackWithDamageResistance(createStartedEncounter(), session, mixed, roll)).toThrow(/confirmar/);
  expect(roll).toHaveBeenCalledTimes(1);
});
