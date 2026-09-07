import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import {
  advanceSessionDurations,
  applySessionEvent,
  createSessionState,
  type AbilityId,
} from "../../session-state";
import type { Effect, Power } from "../../powers";
import {
  executeAfflictionRecoverySave,
  executeAfflictionThirdDegreeRecovery,
  createAfflictionStages,
  executePowerSavingThrowWithAffliction,
  executePowerSavingThrowWithAfflictionOutcome,
  executeProgressiveAfflictionSave,
  type AfflictionRecoverySaveRequest,
  type AfflictionThirdDegreeRecoveryRequest,
  type ProgressiveAfflictionSaveRequest,
} from "./execute-power-saving-affliction";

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

const sleepingAfflictionPower: Power = {
  ...power,
  id: "sleeping-power",
  modifiers: [
    {
      id: "sonifero-1",
      modifierId: "sonifero",
      modifier: {
        id: "sonifero",
        name: "Sonífero",
        type: "extra",
        costPerRank: 0,
        description: "Troca Incapacitado por Adormecido.",
      },
    },
  ],
};

const defenselessAfflictionPower: Power = {
  ...power,
  effectOptions: {
    aflicao: {
      ...power.effectOptions?.aflicao,
      aflicaoGrau2: "indefeso",
    },
  },
};

const cumulativePower: Power = {
  ...power,
  modifiers: [
    {
      id: "cumulativo-1",
      modifierId: "cumulativo",
      modifier: {
        id: "cumulativo",
        name: "Cumulativo",
        type: "extra",
        costPerRank: 1,
        appliesTo: ["aflicao"],
        description: "Soma graus de falha",
      },
    },
  ],
};

const progressivePower: Power = {
  ...power,
  descriptors: ["doença"],
  modifiers: [
    {
      id: "progressiva-1",
      modifierId: "progressiva",
      modifier: {
        id: "progressiva",
        name: "Progressiva",
        type: "extra",
        costPerRank: 2,
        appliesTo: ["aflicao"],
        description: "Aumenta um grau na próxima rodada",
      },
    },
  ],
};

const extraConditionPower: Power = {
  ...power,
  modifiers: [
    {
      id: "condicao-extra-1",
      modifierId: "condicao-extra",
      modifier: {
        id: "condicao-extra",
        name: "Condição Extra",
        type: "extra",
        costPerRank: 1,
        appliesTo: ["aflicao"],
        description: "Adiciona uma condição por grau",
      },
    },
  ],
  effectOptions: {
    aflicao: {
      ...power.effectOptions?.aflicao,
      aflicaoGrau1Extras: ["impedido"],
      aflicaoGrau2Extras: ["vulneravel"],
      aflicaoGrau3Extras: ["desatento"],
    },
  },
};

const doubleExtraConditionPower: Power = {
  ...extraConditionPower,
  modifiers: [
    ...extraConditionPower.modifiers,
    {
      id: "condicao-extra-2",
      modifierId: "condicao-extra",
      modifier: extraConditionPower.modifiers[0].modifier,
    },
  ],
  effectOptions: {
    aflicao: {
      ...extraConditionPower.effectOptions?.aflicao,
      aflicaoGrau1Extras: ["impedido", "fatigado"],
      aflicaoGrau2Extras: ["vulneravel", "exausto"],
      aflicaoGrau3Extras: ["desatento", "controlado"],
    },
  },
};

const rankedExtraConditionPower: Power = {
  ...doubleExtraConditionPower,
  modifiers: doubleExtraConditionPower.modifiers
    .slice(0, 1)
    .map((modifier) => ({
      ...modifier,
      options: { rank: 2 },
    })),
};

const limitedDegreePower: Power = {
  ...power,
  modifiers: [
    {
      id: "grau-limitado-1",
      modifierId: "grau-limitado",
      modifier: {
        id: "grau-limitado",
        name: "Grau Limitado",
        type: "falha",
        costPerRank: -1,
        appliesTo: ["aflicao"],
        description: "Limita a dois graus",
      },
    },
  ],
};

const instantRecoveryModifier = {
  id: "recuperacao-instantanea-1",
  modifierId: "recuperacao-instantanea",
  modifier: {
    id: "recuperacao-instantanea",
    name: "Recuperação Instantânea",
    type: "falha" as const,
    costPerRank: -1,
    appliesTo: ["aflicao"],
    description: "Recupera no fim da duração",
  },
};

const instantRecoveryPower: Power = {
  ...power,
  modifiers: [instantRecoveryModifier],
};

const instantRecoveryExtraConditionPower: Power = {
  ...extraConditionPower,
  modifiers: [...extraConditionPower.modifiers, instantRecoveryModifier],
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

function request() {
  return {
    use: {
      power,
      actorId: "hero-1",
      targetId: "villain-1",
      rule: { effectId: "aflicao", actionType: "standard" as const },
      modifiers: [],
    },
    conditionInstanceIdPrefix: "use-1",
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

function sessionWithAbsentAbilities(
  absentAbilities: readonly AbilityId[],
): ReturnType<typeof createSessionState> {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "villain-1",
    kind: "character",
    absentAbilities,
  }).state;
}

describe("createAfflictionStages", () => {
  it("derives the resistance and configured conditions without executing an action", () => {
    const result = createAfflictionStages(
      power,
      "aflicao",
      "villain-1",
      "preview-1",
    );

    expect(result.save).toBe("vontade");
    expect(result.stages).toHaveLength(3);
    expect(result.stages[1].condition).toMatchObject({
      id: "preview-1:degree-2",
      conditionId: "atordoado",
      participantId: "villain-1",
    });
  });
});

function sessionWithAfflictionStage(stage: number) {
  return {
    participants: {
      "villain-1": {
        conditions: [
          {
            id: `existing-stage-${stage}`,
            participantId: "villain-1",
            conditionId: stage === 1 ? "tonto" : "atordoado",
            label: stage === 1 ? "Tonto" : "Atordoado",
            components: ["condition"],
            source: "power:power-1:effect:aflicao",
            stage,
          },
        ],
        damage: 0,
        fatigue: 0,
        heroPoints: 1,
        extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
        temporaryModifiers: [],
      },
    },
  };

  const extraConditionPower: Power = {
    ...power,
    modifiers: [
      {
        id: "condicao-extra-1",
        modifierId: "condicao-extra",
        modifier: {
          id: "condicao-extra",
          name: "Condição Extra",
          type: "extra",
          costPerRank: 1,
          appliesTo: ["aflicao"],
          description: "Adiciona uma condição por grau",
        },
      },
    ],
    effectOptions: {
      aflicao: {
        ...power.effectOptions?.aflicao,
        aflicaoGrau1Extras: ["impedido"],
        aflicaoGrau2Extras: ["vulneravel"],
        aflicaoGrau3Extras: ["desatento"],
      },
    },
  };
}

function progressiveRequest(
  overrides: Partial<ProgressiveAfflictionSaveRequest> = {},
): ProgressiveAfflictionSaveRequest {
  return {
    power: progressivePower,
    actorId: "hero-1",
    targetId: "villain-1",
    effectId: "aflicao",
    modifiers: [],
    conditionInstanceIdPrefix: "maintenance-1",
    ...overrides,
  };
}

function recoveryRequest(
  overrides: Partial<AfflictionRecoverySaveRequest> = {},
): AfflictionRecoverySaveRequest {
  return {
    power,
    actorId: "hero-1",
    targetId: "villain-1",
    effectId: "aflicao",
    modifiers: [],
    ...overrides,
  };
}

const treatmentSkill = {
  id: "TRATAMENTO",
  name: "Tratamento",
  attribute: "INT",
  value: 4,
  onlyTrained: true,
};

const treatmentAttribute = {
  id: "INT",
  name: "Intelecto",
  abbreviation: "INT",
  color: "blue",
  value: 3,
  type: "attribute" as const,
};

function thirdDegreeRecoveryRequest(
  overrides: Partial<AfflictionThirdDegreeRecoveryRequest> = {},
): AfflictionThirdDegreeRecoveryRequest {
  return {
    power,
    targetId: "villain-1",
    effectId: "aflicao",
    recovery: { kind: "time", minutes: 1 },
    ...overrides,
  };
}

function sessionWithTreatmentParticipant() {
  return applySessionEvent(sessionWithAfflictionStage(3), {
    type: "apply-condition",
    condition: {
      id: "treatment-actor-condition",
      participantId: "hero-1",
      conditionId: "alerta",
      label: "Alerta",
      components: ["condition"],
    },
  }).state;
}

function sessionWithAbsentIntellectTreatmentParticipant() {
  return applySessionEvent(sessionWithAfflictionStage(3), {
    type: "register-participant",
    participantId: "hero-1",
    kind: "character",
    absentAbilities: ["INT"],
  }).state;
}

function addDiseaseProtection(
  session: ReturnType<typeof sessionWithAfflictionStage>,
) {
  return applySessionEvent(session, {
    type: "apply-temporary-modifier",
    modifier: {
      id: "treatment:disease-poison:villain-1:1",
      participantId: "villain-1",
      label: "Tratamento contra doença",
      value: 5,
      appliesTo: ["salvamento"],
      appliesToDescriptors: ["doença"],
      consumption: "next-applicable-check",
      source: "treatment:disease-poison",
    },
  }).state;
}

describe("executePowerSavingThrowWithAffliction", () => {
  it("reports automatic failure without choosing an Affliction condition", () => {
    const roller = vi.fn(() => 20);

    const result = executePowerSavingThrowWithAfflictionOutcome(
      createStartedEncounter(),
      sessionWithAbsentAbilities(["PRO"]),
      {
        ...request(),
        use: { ...request().use, targetCharacter },
      },
      roller,
    );

    expect(result.kind).toBe("automatic-failure");
    if (result.kind === "automatic-failure") {
      expect(result.use.absentAbilities).toEqual(["PRO"]);
      expect(result.consequence).toBe("not-applied");
      expect(result.application).toBeNull();
      expect(result.stages).toHaveLength(3);
      expect(result.use.encounter.actionsByParticipant["hero-1"].standard).toBe(
        0,
      );
      expect(result.use.session.participants["villain-1"].conditions).toEqual(
        [],
      );
    }
    expect(roller).not.toHaveBeenCalled();
  });

  it("keeps normal Affliction application for an eligible character", () => {
    const roller = vi.fn(() => 10);

    const result = executePowerSavingThrowWithAfflictionOutcome(
      createStartedEncounter(),
      sessionWithAbsentAbilities([]),
      {
        ...request(),
        use: { ...request().use, targetCharacter },
      },
      roller,
    );

    expect(result.kind).toBe("resolved");
    if (result.kind === "resolved") {
      expect(result.use.application.stage).not.toBeNull();
      expect(result.use.use.execution.resolution.request.save).toBe("vontade");
    }
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("replaces degree-three Incapacitated with Asleep for Sonífero", () => {
    const result = executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      {
        ...request(),
        use: { ...request().use, power: sleepingAfflictionPower },
      },
      () => 1,
    );

    expect(result.stages[2].condition).toMatchObject({
      conditionId: "adormecido",
      label: "Adormecido",
      stage: 3,
    });
    expect(
      result.application.state.participants["villain-1"].conditions,
    ).toEqual([
      expect.objectContaining({
        conditionId: "adormecido",
        stage: 3,
      }),
    ]);
  });

  it("derives the save and applies the selected failure stage", () => {
    const rollD20 = vi.fn(() => 10);

    const result = executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      request(),
      rollD20,
    );

    expect(rollD20).toHaveBeenCalledTimes(1);
    expect(result.use.execution.resolution.request.save).toBe("vontade");
    expect(result.stages.map((stage) => stage.condition.conditionId)).toEqual([
      "tonto",
      "atordoado",
      "incapacitado",
    ]);
    expect(result.application?.stage?.condition.conditionId).toBe("atordoado");
    expect(
      result.application?.state.participants["villain-1"].conditions,
    ).toEqual([
      expect.objectContaining({
        id: "use-1:degree-2",
        conditionId: "atordoado",
        participantId: "villain-1",
        stage: 2,
      }),
    ]);
  });

  it("accepts defenseless as the selected second-degree condition", () => {
    const result = executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      {
        ...request(),
        use: { ...request().use, power: defenselessAfflictionPower },
      },
      () => 10,
    );

    expect(result.application?.stage).toMatchObject({
      failureDegree: 2,
      condition: {
        conditionId: "indefeso",
        label: "Indefeso",
        stage: 2,
      },
    });
    expect(
      result.application?.state.participants["villain-1"].conditions,
    ).toEqual([
      expect.objectContaining({
        conditionId: "indefeso",
        stage: 2,
      }),
    ]);
  });

  it("uses the default resistance and first catalog options", () => {
    const defaultPower = { ...power, effectOptions: undefined };

    const result = executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      { ...request(), use: { ...request().use, power: defaultPower } },
      () => 8,
    );

    expect(result.use.execution.resolution.request.save).toBe("fortitude");
    expect(result.stages.map((stage) => stage.condition.conditionId)).toEqual([
      "tonto",
      "vulneravel",
      "adormecido",
    ]);
  });

  it("does not apply a condition when the target resists", () => {
    const session = createSessionState();

    const result = executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      session,
      request(),
      () => 15,
    );

    expect(result.use.execution.resolution.outcome).toBe("resisted");
    expect(result.application).toMatchObject({ stage: null, changed: false });
    expect(session).toEqual(createSessionState());
  });

  it("gives instant recovery afflictions a one-round duration", () => {
    const result = executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      { ...request(), use: { ...request().use, power: instantRecoveryPower } },
      () => 10,
    );

    expect(
      result.application.state.participants["villain-1"].conditions,
    ).toEqual([
      expect.objectContaining({
        conditionId: "atordoado",
        duration: { kind: "rounds", remaining: 1 },
      }),
    ]);
  });

  it("expires instant recovery conditions when the round advances", () => {
    const result = executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      { ...request(), use: { ...request().use, power: instantRecoveryPower } },
      () => 10,
    );

    const nextSession = advanceSessionDurations(result.application.state);

    expect(nextSession.participants["villain-1"].conditions).toEqual([]);
  });

  it("applies the one-round duration to extra conditions too", () => {
    const result = executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      {
        ...request(),
        use: {
          ...request().use,
          power: instantRecoveryExtraConditionPower,
        },
      },
      () => 10,
    );

    expect(
      result.application.state.participants["villain-1"].conditions,
    ).toEqual([
      expect.objectContaining({
        conditionId: "atordoado",
        duration: { kind: "rounds", remaining: 1 },
      }),
      expect.objectContaining({
        conditionId: "vulneravel",
        duration: { kind: "rounds", remaining: 1 },
      }),
    ]);
  });

  it("does not activate when the modifier targets another effect", () => {
    const unrelatedPower: Power = {
      ...instantRecoveryPower,
      modifiers: [
        {
          ...instantRecoveryModifier,
          modifier: {
            ...instantRecoveryModifier.modifier,
            appliesTo: ["dano"],
          },
        },
      ],
    };

    const result = executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      { ...request(), use: { ...request().use, power: unrelatedPower } },
      () => 10,
    );

    expect(
      result.application.state.participants["villain-1"].conditions[0].duration,
    ).toBeUndefined();
  });

  it("does not invent a one-round duration for sustained effects", () => {
    const sustainedPower: Power = {
      ...instantRecoveryPower,
      effectOptions: {
        ...power.effectOptions,
        aflicao: {
          ...power.effectOptions?.aflicao,
          duration: "sustentado",
        },
      },
    };

    const result = executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      { ...request(), use: { ...request().use, power: sustainedPower } },
      () => 10,
    );

    expect(
      result.application.state.participants["villain-1"].conditions[0].duration,
    ).toBeUndefined();
  });

  it("rejects an invalid configured option before rolling", () => {
    const rollD20 = vi.fn(() => 5);
    const invalidPower = {
      ...power,
      effectOptions: { aflicao: { aflicaoGrau2: "unknown-condition" } },
    };

    expect(() =>
      executePowerSavingThrowWithAffliction(
        createStartedEncounter(),
        createSessionState(),
        { ...request(), use: { ...request().use, power: invalidPower } },
        rollD20,
      ),
    ).toThrow("affliction condition option is invalid");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("keeps the request and power inputs immutable", () => {
    const currentRequest = request();
    const beforePower = structuredClone(power);
    const beforeRequest = structuredClone(currentRequest);

    executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      currentRequest,
      () => 5,
    );

    expect(power).toEqual(beforePower);
    expect(currentRequest).toEqual(beforeRequest);
  });

  it("sums the current failure with the same affliction when cumulative", () => {
    const session = sessionWithAfflictionStage(1);

    const result = executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      session,
      { ...request(), use: { ...request().use, power: cumulativePower } },
      () => 14,
    );

    expect(result.application.stage?.failureDegree).toBe(2);
    expect(
      result.application.state.participants["villain-1"].conditions,
    ).toEqual([
      expect.objectContaining({
        conditionId: "atordoado",
        stage: 2,
      }),
    ]);
  });

  it("does not activate cumulative semantics when the modifier targets another effect", () => {
    const scopedPower: Power = {
      ...cumulativePower,
      modifiers: cumulativePower.modifiers.map((entry) => ({
        ...entry,
        modifier: { ...entry.modifier, appliesTo: ["dano"] },
      })),
    };
    const result = executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      sessionWithAfflictionStage(1),
      { ...request(), use: { ...request().use, power: scopedPower } },
      () => 14,
    );

    expect(result.application.stage?.failureDegree).toBe(1);
    expect(result.application.changed).toBe(false);
  });
});

describe("executeAfflictionRecoverySave", () => {
  it("removes related first- and second-degree conditions on a resisted save", () => {
    const result = executeAfflictionRecoverySave(
      sessionWithAfflictionStage(1),
      recoveryRequest(),
      () => 15,
    );

    expect(result.status).toBe("ended");
    expect(result.resolution.outcome).toBe("resisted");
    expect(result.stage).toBeNull();
    expect(result.session.participants["villain-1"].conditions).toEqual([]);
    expect(result.events).toEqual([
      {
        type: "remove-condition",
        participantId: "villain-1",
        conditionInstanceId: "existing-stage-1",
      },
    ]);
  });

  it("maintains the current condition when the recovery save fails", () => {
    const session = sessionWithAfflictionStage(2);
    const result = executeAfflictionRecoverySave(
      session,
      recoveryRequest(),
      () => 14,
    );

    expect(result.status).toBe("maintained");
    expect(result.resolution.outcome).toBe("failed");
    expect(result.stage?.failureDegree).toBe(2);
    expect(result.session).toEqual(session);
    expect(result.events).toEqual([]);
  });

  it("requires recovery instead of rolling against a third-degree condition", () => {
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executeAfflictionRecoverySave(
        sessionWithAfflictionStage(3),
        recoveryRequest(),
        rollD20,
      ),
    ).toThrow("affliction third degree requires recovery");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("keeps progressive maintenance exclusive to its dedicated operation", () => {
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executeAfflictionRecoverySave(
        sessionWithAfflictionStage(1),
        recoveryRequest({ power: progressivePower }),
        rollD20,
      ),
    ).toThrow("affliction recovery does not support progressiva");
    expect(rollD20).not.toHaveBeenCalled();
  });
});

describe("executeAfflictionThirdDegreeRecovery", () => {
  it("removes a third-degree affliction after one minute of recovery", () => {
    const result = executeAfflictionThirdDegreeRecovery(
      sessionWithAfflictionStage(3),
      thirdDegreeRecoveryRequest(),
    );

    expect(result.status).toBe("ended");
    expect(result.resolution).toBeNull();
    expect(result.events).toEqual([
      {
        type: "remove-condition",
        participantId: "villain-1",
        conditionInstanceId: "existing-stage-3",
      },
    ]);
    expect(result.session.participants["villain-1"].conditions).toEqual([]);
  });

  it("keeps the third-degree affliction when less than one minute elapsed", () => {
    const session = sessionWithAfflictionStage(3);
    const result = executeAfflictionThirdDegreeRecovery(
      session,
      thirdDegreeRecoveryRequest({ recovery: { kind: "time", minutes: 0.5 } }),
    );

    expect(result.status).toBe("maintained");
    expect(result.resolution).toBeNull();
    expect(result.session).toBe(session);
    expect(result.events).toEqual([]);
  });

  it("removes a third-degree affliction after successful Treatment", () => {
    const result = executeAfflictionThirdDegreeRecovery(
      sessionWithTreatmentParticipant(),
      thirdDegreeRecoveryRequest({
        recovery: {
          kind: "treatment",
          actorId: "hero-1",
          skills: [treatmentSkill],
          attributes: [treatmentAttribute],
        },
      }),
      () => 8,
    );

    expect(result.status).toBe("ended");
    if (result.resolution?.kind !== "resolved") {
      throw new Error("expected a resolved Treatment check");
    }
    expect(result.resolution.result.skill.check.request.target).toEqual({
      label: "CD de Recuperação de Aflição",
      value: 15,
      kind: "cd",
    });
    expect(result.events).toEqual([
      {
        type: "remove-condition",
        participantId: "villain-1",
        conditionInstanceId: "existing-stage-3",
      },
    ]);
    expect(result.session.participants["villain-1"].conditions).toEqual([]);
  });

  it("keeps the third-degree affliction after failed Treatment", () => {
    const session = sessionWithTreatmentParticipant();
    const result = executeAfflictionThirdDegreeRecovery(
      session,
      thirdDegreeRecoveryRequest({
        recovery: {
          kind: "treatment",
          actorId: "hero-1",
          skills: [treatmentSkill],
          attributes: [treatmentAttribute],
        },
      }),
      () => 1,
    );

    expect(result.status).toBe("maintained");
    if (result.resolution?.kind !== "resolved") {
      throw new Error("expected a resolved Treatment check");
    }
    expect(result.resolution.result.skill.check.outcome).toBe("failure");
    expect(result.session).toBe(session);
    expect(result.events).toEqual([]);
  });

  it("keeps third-degree affliction without rolling when Intellect is absent", () => {
    const session = sessionWithAbsentIntellectTreatmentParticipant();
    const before = structuredClone(session);
    const rollD20 = vi.fn(() => 20);

    const result = executeAfflictionThirdDegreeRecovery(
      session,
      thirdDegreeRecoveryRequest({
        recovery: {
          kind: "treatment",
          actorId: "hero-1",
          skills: [treatmentSkill],
          attributes: [treatmentAttribute],
        },
      }),
      rollD20,
    );

    expect(result.status).toBe("maintained");
    expect(result.resolution?.kind).toBe("automatic-failure");
    if (result.resolution?.kind === "automatic-failure") {
      expect(result.resolution.requiredAbilityId).toBe("INT");
    }
    expect(result.events).toEqual([]);
    expect(result.session).toBe(session);
    expect(session).toEqual(before);
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("requires third degree and outside help before rolling", () => {
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executeAfflictionThirdDegreeRecovery(
        sessionWithAfflictionStage(2),
        thirdDegreeRecoveryRequest({
          recovery: {
            kind: "treatment",
            actorId: "villain-1",
            skills: [treatmentSkill],
            attributes: [treatmentAttribute],
          },
        }),
        rollD20,
      ),
    ).toThrow(
      "affliction third-degree recovery requires a third-degree condition",
    );
    expect(rollD20).not.toHaveBeenCalled();

    expect(() =>
      executeAfflictionThirdDegreeRecovery(
        sessionWithTreatmentParticipant(),
        thirdDegreeRecoveryRequest({
          recovery: {
            kind: "treatment",
            actorId: "villain-1",
            skills: [treatmentSkill],
            attributes: [treatmentAttribute],
          },
        }),
        rollD20,
      ),
    ).toThrow("affliction treatment requires outside help");
    expect(rollD20).not.toHaveBeenCalled();
  });
});

describe("executeProgressiveAfflictionSave", () => {
  it("ends the current stage when the maintenance save succeeds", () => {
    const result = executeProgressiveAfflictionSave(
      sessionWithAfflictionStage(1),
      progressiveRequest(),
      () => 15,
    );

    expect(result.status).toBe("ended");
    expect(result.stage).toBeNull();
    expect(result.resolution.outcome).toBe("resisted");
    expect(result.session.participants["villain-1"].conditions).toEqual([]);
    expect(result.events.map((event) => event.type)).toEqual([
      "remove-condition",
    ]);
  });

  it("advances exactly one degree when the maintenance save fails", () => {
    const result = executeProgressiveAfflictionSave(
      sessionWithAfflictionStage(1),
      progressiveRequest(),
      () => 5,
    );

    expect(result.status).toBe("progressed");
    expect(result.resolution.outcome).toBe("failed");
    expect(result.stage?.failureDegree).toBe(2);
    expect(result.session.participants["villain-1"].conditions).toEqual([
      expect.objectContaining({
        conditionId: "atordoado",
        stage: 2,
      }),
    ]);
  });

  it("does not roll a third-degree affliction because it requires recovery", () => {
    const rollD20 = vi.fn(() => 1);

    expect(() =>
      executeProgressiveAfflictionSave(
        sessionWithAfflictionStage(3),
        progressiveRequest(),
        rollD20,
      ),
    ).toThrow("progressive affliction third degree requires recovery");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("consumes a matching temporary save bonus before resolving maintenance", () => {
    const session = addDiseaseProtection(sessionWithAfflictionStage(1));
    const result = executeProgressiveAfflictionSave(
      session,
      progressiveRequest(),
      () => 10,
    );

    expect(result.status).toBe("ended");
    expect(result.resolution.check.total).toBe(15);
    expect(result.events.map((event) => event.type)).toEqual([
      "remove-temporary-modifier",
      "remove-condition",
    ]);
    expect(result.session.participants["villain-1"].temporaryModifiers).toEqual(
      [],
    );
  });

  it("applies one configured extra condition per extra modifier application", () => {
    const result = executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      {
        ...request(),
        use: { ...request().use, power: extraConditionPower },
      },
      () => 10,
    );

    expect(result.application.events.map((event) => event.type)).toEqual([
      "apply-condition",
      "apply-condition",
    ]);
    expect(
      result.application.state.participants["villain-1"].conditions,
    ).toEqual([
      expect.objectContaining({
        conditionId: "atordoado",
        stage: 2,
      }),
      expect.objectContaining({
        conditionId: "vulneravel",
        stage: 2,
      }),
    ]);
  });

  it("rejects an extra modifier without one configured condition per degree", () => {
    const rollD20 = vi.fn(() => 10);
    const invalidPower: Power = {
      ...extraConditionPower,
      effectOptions: {
        aflicao: {
          ...extraConditionPower.effectOptions?.aflicao,
          aflicaoGrau2Extras: [],
        },
      },
    };

    expect(() =>
      executePowerSavingThrowWithAffliction(
        createStartedEncounter(),
        createSessionState(),
        {
          ...request(),
          use: { ...request().use, power: invalidPower },
        },
        rollD20,
      ),
    ).toThrow("affliction extra condition options must match modifier count");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("defaults missing extra condition choices to the first catalog option", () => {
    const { aflicaoGrau1Extras: _ignored, ...legacyOptions } =
      extraConditionPower.effectOptions!.aflicao;
    const legacyPower: Power = {
      ...extraConditionPower,
      effectOptions: { aflicao: legacyOptions },
    };

    const result = executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      {
        ...request(),
        use: { ...request().use, power: legacyPower },
      },
      () => 14,
    );

    expect(
      result.application.state.participants["villain-1"].conditions.map(
        (condition) => condition.conditionId,
      ),
    ).toEqual(["tonto", "tonto"]);
  });

  it("applies one additional condition for each extra modifier application", () => {
    const result = executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      {
        ...request(),
        use: { ...request().use, power: doubleExtraConditionPower },
      },
      () => 10,
    );

    expect(result.application.events).toHaveLength(3);
    expect(
      result.application.state.participants["villain-1"].conditions.map(
        (condition) => condition.conditionId,
      ),
    ).toEqual(["atordoado", "vulneravel", "exausto"]);
  });

  it("uses a modifier rank as repeated applications", () => {
    const result = executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      {
        ...request(),
        use: { ...request().use, power: rankedExtraConditionPower },
      },
      () => 10,
    );

    expect(result.application.events).toHaveLength(3);
  });

  it("limits an affliction to two degrees with one application", () => {
    const result = executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      {
        ...request(),
        use: { ...request().use, power: limitedDegreePower },
      },
      () => 5,
    );

    expect(result.stages).toHaveLength(2);
    expect(result.application.stage?.failureDegree).toBe(2);
    expect(
      result.application.state.participants["villain-1"].conditions,
    ).toEqual([
      expect.objectContaining({ conditionId: "atordoado", stage: 2 }),
    ]);
  });

  it("limits an affliction to one degree with two applications", () => {
    const powerWithTwoApplications: Power = {
      ...limitedDegreePower,
      modifiers: limitedDegreePower.modifiers.map((modifier) => ({
        ...modifier,
        options: { rank: 2 },
      })),
    };

    const result = executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      {
        ...request(),
        use: { ...request().use, power: powerWithTwoApplications },
      },
      () => 5,
    );

    expect(result.stages).toHaveLength(1);
    expect(result.application.stage?.failureDegree).toBe(1);
    expect(
      result.application.state.participants["villain-1"].conditions,
    ).toEqual([expect.objectContaining({ conditionId: "tonto", stage: 1 })]);
  });

  it("does not limit an affliction when the flaw targets another effect", () => {
    const result = executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      {
        ...request(),
        use: {
          ...request().use,
          power: {
            ...limitedDegreePower,
            modifiers: limitedDegreePower.modifiers.map((modifier) => ({
              ...modifier,
              modifier: { ...modifier.modifier, appliesTo: ["dano"] },
            })),
          },
        },
      },
      () => 5,
    );

    expect(result.application.stage?.failureDegree).toBe(3);
  });
});
