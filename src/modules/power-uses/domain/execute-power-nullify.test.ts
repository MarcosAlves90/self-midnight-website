import { describe, expect, it, vi } from "vitest";

import { applySessionEvent, createSessionState } from "../../session-state";
import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { EncounterState } from "../../encounter-state";
import type { Effect, Modifier, Power } from "../../powers";
import {
  executePowerNullify,
  executePowerNullifyArea,
  executePowerNullifyAreaLinger,
  executePowerNullifyRetry,
  executePowerNullifySimultaneous,
  type PowerNullifyAreaUseRequest,
  type PowerNullifyTarget,
  type PowerNullifyUseRequest,
} from "./execute-power-nullify";

const nullifyEffect: Effect = {
  id: "nulificar",
  name: "Nulificar",
  baseCost: 1,
  description: "Desliga efeitos de um descritor.",
  category: "controle",
  action: "padrao",
  range: "distancia",
  duration: "instantaneo",
};

const nullifyPower: Power = {
  id: "nullify-power-1",
  name: "Campo nulo",
  effects: [nullifyEffect],
  rank: 5,
  descriptors: ["energia"],
  modifiers: [],
};

const effortlessModifier: Modifier = {
  id: "sem-esforco",
  name: "Sem Esforço",
  type: "extra",
  costPerRank: 1,
  appliesTo: ["nulificar"],
  description: "Retry de Nulificar sem Esforço Extra.",
};

const effortlessPower: Power = {
  ...nullifyPower,
  modifiers: [
    {
      id: "sem-esforco-1",
      modifierId: effortlessModifier.id,
      modifier: effortlessModifier,
      appliesTo: ["nulificar"],
    },
  ],
};

const simultaneousModifier: Modifier = {
  id: "simultaneo",
  name: "Simultâneo",
  type: "extra",
  costPerRank: 1,
  appliesTo: ["nulificar"],
  description: "Nulifica todos os efeitos do descritor de uma vez.",
};

const preciseModifier: Modifier = {
  id: "preciso-nulificar",
  name: "Preciso",
  type: "extra",
  costPerRank: 1,
  isFlat: true,
  appliesTo: ["nulificar"],
  description: "Escolhe quais efeitos Simultaneous serão nulificados.",
};

const randomizeModifier: Modifier = {
  id: "randomizar-nulificar",
  name: "Randomizar",
  type: "extra",
  costPerRank: 0,
  appliesTo: ["nulificar"],
  description: "Aplica Incontrolável ao efeito alvo.",
};

const simultaneousPower: Power = {
  ...nullifyPower,
  modifiers: [
    {
      id: "simultaneo-1",
      modifierId: simultaneousModifier.id,
      modifier: simultaneousModifier,
      appliesTo: ["nulificar"],
    },
  ],
};

const areaModifier: Modifier = {
  id: "area",
  name: "Área",
  type: "extra",
  costPerRank: 1,
  appliesTo: ["nulificar"],
  description: "Nulificar funciona em uma área.",
};

const areaPower: Power = {
  ...nullifyPower,
  id: "nullify-area-power-1",
  modifiers: [
    {
      id: "area-1",
      modifierId: areaModifier.id,
      modifier: areaModifier,
      appliesTo: ["nulificar"],
    },
  ],
};

const rangePerceptionAreaPower: Power = {
  ...areaPower,
  id: "nullify-area-perception-range-power-1",
  effects: [{ ...nullifyEffect, range: "percepcao" }],
};

const nonInstantAreaPower: Power = {
  ...areaPower,
  id: "nullify-area-duration-power-1",
  effects: [{ ...nullifyEffect, duration: "sustentado" }],
};

const randomizeAreaPower: Power = {
  ...areaPower,
  id: "nullify-randomize-area-power-1",
  modifiers: [
    ...areaPower.modifiers,
    {
      id: "randomizar-nulificar-1",
      modifierId: randomizeModifier.id,
      modifier: randomizeModifier,
      appliesTo: ["nulificar"],
    },
  ],
};

const concentrationModifier: Modifier = {
  id: "concentracao-nulificar",
  name: "Concentração",
  type: "extra",
  costPerRank: 1,
  appliesTo: ["nulificar"],
  description: "Mantém o efeito de Nulificar ativo.",
};

const selectiveModifier: Modifier = {
  id: "seletivo",
  name: "Seletivo",
  type: "extra",
  costPerRank: 1,
  appliesTo: ["nulificar"],
  description: "Escolhe quais alvos de uma área são afetados.",
};

const selectiveAreaPower: Power = {
  ...areaPower,
  id: "nullify-selective-area-power-1",
  modifiers: [
    ...areaPower.modifiers,
    {
      id: "seletivo-1",
      modifierId: selectiveModifier.id,
      modifier: selectiveModifier,
      appliesTo: ["nulificar"],
    },
  ],
};

const sideEffectModifier: Modifier = {
  id: "efeito-colateral",
  name: "Efeito Colateral",
  type: "falha",
  costPerRank: -1,
  description: "A falha de Nulificar exige adjudicação de backlash.",
};

const sideEffectPower: Power = {
  ...nullifyPower,
  id: "nullify-side-effect-power-1",
  modifiers: [
    {
      id: "efeito-colateral-1",
      modifierId: sideEffectModifier.id,
      modifier: sideEffectModifier,
      appliesTo: ["nulificar"],
    },
  ],
};

const sideEffectSimultaneousPower: Power = {
  ...simultaneousPower,
  id: "nullify-side-effect-simultaneous-power-1",
  modifiers: [
    ...simultaneousPower.modifiers,
    {
      id: "efeito-colateral-1",
      modifierId: sideEffectModifier.id,
      modifier: sideEffectModifier,
      appliesTo: ["nulificar"],
    },
  ],
};

const sideEffectSelectiveAreaPower: Power = {
  ...selectiveAreaPower,
  id: "nullify-side-effect-selective-area-power-1",
  modifiers: [
    ...selectiveAreaPower.modifiers,
    {
      id: "efeito-colateral-1",
      modifierId: sideEffectModifier.id,
      modifier: sideEffectModifier,
      appliesTo: ["nulificar"],
    },
  ],
};

const randomizePower: Power = {
  ...nullifyPower,
  id: "nullify-randomize-power-1",
  modifiers: [
    {
      id: "randomizar-nulificar-1",
      modifierId: randomizeModifier.id,
      modifier: randomizeModifier,
      appliesTo: ["nulificar"],
    },
  ],
};

const randomizeSimultaneousPower: Power = {
  ...simultaneousPower,
  id: "nullify-randomize-simultaneous-power-1",
  modifiers: [
    ...simultaneousPower.modifiers,
    {
      id: "randomizar-nulificar-1",
      modifierId: randomizeModifier.id,
      modifier: randomizeModifier,
      appliesTo: ["nulificar"],
    },
  ],
};

const alternateResistanceModifier: Modifier = {
  id: "resistencia-alternativa",
  name: "Resistência Alternativa",
  type: "extra",
  costPerRank: 1,
  appliesTo: ["nulificar"],
  description: "Nulificar usa Fortitude em vez de Will.",
};

const alternateResistancePower: Power = {
  ...nullifyPower,
  id: "nullify-alternate-resistance-power-1",
  effectOptions: {
    nulificar: { nulificarResistencia: "fortitude" },
  },
  modifiers: [
    {
      id: "resistencia-alternativa-1",
      modifierId: alternateResistanceModifier.id,
      modifier: alternateResistanceModifier,
      appliesTo: ["nulificar"],
    },
  ],
};

const alternateResistanceSimultaneousPower: Power = {
  ...alternateResistancePower,
  id: "nullify-alternate-resistance-simultaneous-power-1",
  modifiers: [
    ...alternateResistancePower.modifiers,
    {
      id: "simultaneo-1",
      modifierId: simultaneousModifier.id,
      modifier: simultaneousModifier,
      appliesTo: ["nulificar"],
    },
  ],
};

const broadModifier: Modifier = {
  id: "amplo",
  name: "Amplo",
  type: "extra",
  costPerRank: 1,
  appliesTo: ["nulificar"],
  description: "Nulifica efeitos de um descritor amplo autorizado.",
};

const broadPower: Power = {
  ...nullifyPower,
  descriptors: ["magia"],
  modifiers: [
    {
      id: "amplo-1",
      modifierId: broadModifier.id,
      modifier: broadModifier,
      appliesTo: ["nulificar"],
    },
  ],
};

const broadSimultaneousPower: Power = {
  ...broadPower,
  modifiers: [
    broadPower.modifiers[0],
    {
      id: "simultaneo-1",
      modifierId: simultaneousModifier.id,
      modifier: simultaneousModifier,
      appliesTo: ["nulificar"],
    },
  ],
};

function createStartedEncounter(id = "encounter-1"): EncounterState {
  let state = createEncounterState(id);
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: { id: "hero-1", label: "Herói", initiative: 10 },
  }).state;
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: { id: "villain-1", label: "Vilão", initiative: 5 },
  }).state;
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function createSessionWithActor(): ReturnType<typeof createSessionState> {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero-1",
    kind: "character",
  }).state;
}

function advanceToNextActor(encounter: EncounterState): EncounterState {
  const nextParticipant = applyEncounterEvent(encounter, {
    type: "advance-turn",
  }).state;
  return applyEncounterEvent(nextParticipant, {
    type: "advance-turn",
  }).state;
}

function request(
  targetEffect: PowerNullifyUseRequest["targetEffect"] = {
    effectId: "barreira-1",
    effectRank: 8,
    descriptors: ["energia"],
    innate: false,
    targetRole: "user",
    targetWill: 10,
  },
): PowerNullifyUseRequest {
  return {
    use: {
      power: nullifyPower,
      actorId: "hero-1",
      targetId: "villain-1",
      rule: { effectId: "nulificar", actionType: "standard" },
      modifiers: [{ label: "Ataque", value: 2 }],
      targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
    },
    targetEffect,
    counterModifiers: [],
    targetModifiers: [],
  };
}

function requestWithPower(
  power: Power,
  targetEffect: PowerNullifyUseRequest["targetEffect"] = {
    effectId: "barreira-1",
    effectRank: 8,
    descriptors: ["energia"],
    innate: false,
    targetRole: "user",
    targetWill: 10,
  },
): PowerNullifyUseRequest {
  return {
    ...request(targetEffect),
    use: { ...request(targetEffect).use, power },
  };
}

function requestWithBroadAuthorization(
  power: Power,
  targetEffect: PowerNullifyUseRequest["targetEffect"],
  broadAuthorization: { descriptor: string; effectIds: readonly string[] },
): PowerNullifyUseRequest {
  return {
    ...requestWithPower(power, targetEffect),
    broadAuthorization,
  };
}

function simultaneousRequest(
  targets: readonly PowerNullifyTarget[],
  power: Power = simultaneousPower,
  broadAuthorization?: { descriptor: string; effectIds: readonly string[] },
  availableEffectIds?: readonly string[],
) {
  return {
    use: { ...request().use, power },
    targets,
    counterModifiers: [],
    targetModifiers: [],
    ...(broadAuthorization === undefined ? {} : { broadAuthorization }),
    ...(availableEffectIds === undefined ? {} : { availableEffectIds }),
  };
}

function areaRequest(
  targets: PowerNullifyAreaUseRequest["targets"],
  power: Power = areaPower,
  selectedTargetIds?: readonly string[],
): PowerNullifyAreaUseRequest {
  return {
    power,
    actorId: "hero-1",
    targets,
    rule: { effectId: "nulificar", actionType: "standard" },
    powerCheckModifiers: [],
    counterModifiers: [],
    targetModifiers: [],
    ...(selectedTargetIds === undefined ? {} : { selectedTargetIds }),
  };
}

function areaDurationRequest(
  power: Power,
  durationMode?: unknown,
): PowerNullifyAreaUseRequest {
  const base = areaRequest(
    [
      {
        targetId: "villain-1",
        targetEffect: {
          effectId: "barreira-1",
          effectRank: 8,
          descriptors: ["energia"],
          innate: false,
          targetRole: "user",
          targetWill: 10,
        },
      },
    ],
    power,
  );
  return {
    ...base,
    rule: {
      ...base.rule,
      ...(durationMode === undefined ? {} : { durationMode }),
    },
  } as unknown as PowerNullifyAreaUseRequest;
}

describe("power nullify use", () => {
  it("returns miss without rolling the opposed check", () => {
    const roller = vi.fn(() => 1);

    const result = executePowerNullify(
      createStartedEncounter(),
      request(),
      roller,
    );

    expect(result.outcome).toBe("miss");
    expect(result.counter).toBeNull();
    expect(roller).toHaveBeenCalledTimes(1);
    expect(result.attack.execution.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    });
  });

  it("hands off an attack miss to Side Effect adjudication", () => {
    const result = executePowerNullify(
      createStartedEncounter(),
      requestWithPower(sideEffectPower),
      () => 1,
    );

    expect(result.sideEffect).toEqual({
      actorId: "hero-1",
      powerId: sideEffectPower.id,
      failure: "attack-miss",
      targets: [{ targetId: "villain-1", effectId: "barreira-1" }],
      modifierId: "efeito-colateral",
      adjudication: "pending",
    });
  });

  it("nullifies the user's effect when the opposed check wins", () => {
    const result = executePowerNullify(
      createStartedEncounter(),
      request(),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1),
    );

    expect(result.outcome).toBe("nullified");
    expect(result.targetResistance).toBe(10);
    expect(result.counter?.winner).toBe("first");
    expect(result.counter?.second.request.modifiers).toContainEqual({
      label: "Resistência do efeito",
      value: 10,
    });
  });

  it("reports the targeted effect as Uncontrolled with Randomize", () => {
    const result = executePowerNullify(
      createStartedEncounter(),
      requestWithPower(randomizePower),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1),
    );

    expect(result.outcome).toBe("randomized");
    expect(result.randomizedEffect).toEqual({
      effectId: "barreira-1",
      effectUserId: "villain-1",
      targetId: "villain-1",
      targetRole: "user",
      powerId: randomizePower.id,
      modifierId: "incontrolavel",
    });
    expect(result.concentration).toBeUndefined();
  });

  it("uses the higher value between effect rank and Will for the user", () => {
    const result = executePowerNullify(
      createStartedEncounter(),
      request({
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: ["energia"],
        innate: false,
        targetRole: "user",
        targetWill: 20,
      }),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(1),
    );

    expect(result.targetResistance).toBe(20);
    expect(result.outcome).toBe("nullified");
  });

  it("reports Will as the effective resistance by default", () => {
    const result = executePowerNullify(
      createStartedEncounter(),
      request(),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1),
    );

    expect(result.targetResistanceKind).toBe("vontade");
  });

  it("projects Will from the target character when a projection source is provided", () => {
    const result = executePowerNullify(
      createStartedEncounter(),
      request({
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: ["energia"],
        innate: false,
        targetRole: "user",
        targetCharacter: {
          character: {
            attributes: [{ id: "PRO", value: 12 }],
            defenses: {
              aparar: 0,
              esquiva: 0,
              fortitude: 0,
              resistencia: 0,
              vontade: 4,
            },
          },
        },
      } as PowerNullifyTarget),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1),
    );

    expect(result.targetResistance).toBe(16);
    expect(result.targetResistanceKind).toBe("vontade");
  });

  it("uses only effect rank when projected Will is absent", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "villain-1",
      kind: "character",
      absentAbilities: ["PRO"],
    }).state;
    const result = executePowerNullify(
      createStartedEncounter(),
      request({
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: ["energia"],
        innate: false,
        targetRole: "user",
        targetCharacter: {
          character: {
            attributes: [{ id: "PRO", value: 12 }],
            defenses: {
              aparar: 0,
              esquiva: 0,
              fortitude: 0,
              resistencia: 0,
              vontade: 20,
            },
          },
          session,
          participantId: "villain-1",
        },
      } as PowerNullifyTarget),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1),
    );

    expect(result.targetResistance).toBe(8);
    expect(result.targetResistanceKind).toBe("effect-rank");
  });

  it("uses only effect rank when projected alternate Fortitude is absent", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "villain-1",
      kind: "character",
      absentAbilities: ["VIG"],
    }).state;
    const result = executePowerNullify(
      createStartedEncounter(),
      requestWithPower(alternateResistancePower, {
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: ["energia"],
        innate: false,
        targetRole: "user",
        targetCharacter: {
          character: {
            attributes: [{ id: "VIG", value: 12 }],
            defenses: {
              aparar: 0,
              esquiva: 0,
              fortitude: 20,
              resistencia: 0,
              vontade: 0,
            },
          },
          session,
          participantId: "villain-1",
        },
      } as PowerNullifyTarget),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1),
    );

    expect(result.targetResistance).toBe(8);
    expect(result.targetResistanceKind).toBe("effect-rank");
  });

  it("rejects mixed raw and projected user defenses before rolling", () => {
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerNullify(
        createStartedEncounter(),
        request({
          effectId: "barreira-1",
          effectRank: 8,
          descriptors: ["energia"],
          innate: false,
          targetRole: "user",
          targetWill: 10,
          targetCharacter: {
            character: {
              attributes: [{ id: "PRO", value: 12 }],
              defenses: {
                aparar: 0,
                esquiva: 0,
                fortitude: 0,
                resistencia: 0,
                vontade: 4,
              },
            },
          },
        } as PowerNullifyTarget),
        roller,
      ),
    ).toThrow(
      "power nullify user target cannot combine raw and projected defense",
    );
    expect(roller).not.toHaveBeenCalled();
  });

  it("uses Fortitude and reports it when Alternate Resistance is applied", () => {
    const result = executePowerNullify(
      createStartedEncounter(),
      requestWithPower(alternateResistancePower, {
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: ["energia"],
        innate: false,
        targetRole: "user",
        targetFortitude: 20,
      } as PowerNullifyTarget),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(1),
    );

    expect(result.targetResistance).toBe(20);
    expect(result.targetResistanceKind).toBe("fortitude");
    expect(result.outcome).toBe("nullified");
  });

  it("keeps effect rank as the resistance for a subject with Alternate Resistance", () => {
    const result = executePowerNullify(
      createStartedEncounter(),
      requestWithPower(alternateResistancePower, {
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: ["energia"],
        innate: false,
        targetRole: "subject",
      }),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1),
    );

    expect(result.targetResistance).toBe(8);
    expect(result.targetResistanceKind).toBe("effect-rank");
  });

  it.each([
    [
      "an invalid resistance option",
      {
        ...alternateResistancePower,
        effectOptions: {
          nulificar: { nulificarResistencia: "reflexos" },
        },
      },
      request().targetEffect,
      "power nullify resistance must be fortitude or vontade",
    ],
    [
      "an alternate resistance without its modifier",
      {
        ...alternateResistancePower,
        modifiers: [],
      },
      request().targetEffect,
      "power nullify alternate resistance requires resistencia-alternativa",
    ],
    [
      "a user target without Fortitude",
      alternateResistancePower,
      {
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: ["energia"],
        innate: false,
        targetRole: "user",
      } as PowerNullifyTarget,
      "power nullify user target Fortitude must be finite",
    ],
    [
      "a user target with non-finite Fortitude",
      alternateResistancePower,
      {
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: ["energia"],
        innate: false,
        targetRole: "user",
        targetFortitude: Number.NaN,
      } as PowerNullifyTarget,
      "power nullify user target Fortitude must be finite",
    ],
  ] as const)("rejects %s before rolling", (_case, power, target, message) => {
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerNullify(
        createStartedEncounter(),
        requestWithPower(power as Power, target),
        roller,
      ),
    ).toThrow(message);
    expect(roller).not.toHaveBeenCalled();
  });

  it("uses only effect rank when the target is the subject", () => {
    const result = executePowerNullify(
      createStartedEncounter(),
      request({
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: ["energia"],
        innate: false,
        targetRole: "subject",
      }),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1),
    );

    expect(result.targetResistance).toBe(8);
    expect(result.outcome).toBe("nullified");
  });

  it("reports a failed opposed check without mutating the encounter", () => {
    const encounter = createStartedEncounter();
    const snapshot = structuredClone(encounter);

    const result = executePowerNullify(
      encounter,
      request(),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(20),
    );

    expect(result.outcome).toBe("not-nullified");
    expect(result.counter?.winner).toBe("second");
    expect(encounter).toEqual(snapshot);
  });

  it("hands off a failed opposition to Side Effect adjudication", () => {
    const result = executePowerNullify(
      createStartedEncounter(),
      requestWithPower(sideEffectPower),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(20),
    );

    expect(result.outcome).toBe("not-nullified");
    expect(result.sideEffect).toEqual({
      actorId: "hero-1",
      powerId: sideEffectPower.id,
      failure: "opposition",
      targets: [{ targetId: "villain-1", effectId: "barreira-1" }],
      modifierId: "efeito-colateral",
      adjudication: "pending",
    });
  });

  it("does not hand off a successful Side Effect Nullify", () => {
    const result = executePowerNullify(
      createStartedEncounter(),
      requestWithPower(sideEffectPower),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1),
    );

    expect(result.outcome).toBe("nullified");
    expect(result).not.toHaveProperty("sideEffect");
  });

  it.each([
    [
      "empty effect id",
      {
        effectId: "",
        effectRank: 8,
        descriptors: ["energia"],
        innate: false,
        targetRole: "subject",
      },
      "power nullify target effect id must not be empty",
    ],
    [
      "negative effect rank",
      {
        effectId: "barreira-1",
        effectRank: -1,
        descriptors: ["energia"],
        innate: false,
        targetRole: "subject",
      },
      "power nullify target effect rank must be a non-negative integer",
    ],
    [
      "user without Will",
      {
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: ["energia"],
        innate: false,
        targetRole: "user",
      },
      "power nullify user target Will must be finite",
    ],
  ] as const)("rejects %s before rolling", (_case, targetEffect, message) => {
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerNullify(
        createStartedEncounter(),
        request(targetEffect),
        roller,
      ),
    ).toThrow(message);
    expect(roller).not.toHaveBeenCalled();
  });

  it("allows a matching descriptor after normalizing case and accents", () => {
    const result = executePowerNullify(
      createStartedEncounter(),
      request({
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: [" ENERGÍA "],
        innate: false,
        targetRole: "user",
        targetWill: 10,
      }),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1),
    );

    expect(result.outcome).toBe("nullified");
  });

  it.each([
    [
      "an incompatible descriptor",
      request({
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: ["magia"],
        innate: false,
        targetRole: "user",
        targetWill: 10,
      }),
      "power nullify descriptors do not match target effect",
    ],
    [
      "a descriptorless target",
      request({
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: [],
        innate: false,
        targetRole: "user",
        targetWill: 10,
      }),
      "power nullify descriptors do not match target effect",
    ],
  ] as const)("rejects %s before rolling", (_case, invalid, message) => {
    const encounter = createStartedEncounter();
    const snapshot = structuredClone(encounter);
    const roller = vi.fn(() => 15);

    expect(() => executePowerNullify(encounter, invalid, roller)).toThrow(
      message,
    );
    expect(roller).not.toHaveBeenCalled();
    expect(encounter).toEqual(snapshot);
  });

  it("rejects a descriptorless Nullify power before rolling", () => {
    const invalid = request();
    invalid.use.power = { ...nullifyPower, descriptors: [] };
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerNullify(createStartedEncounter(), invalid, roller),
    ).toThrow("power nullify descriptors do not match target effect");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects an innate target before rolling", () => {
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerNullify(
        createStartedEncounter(),
        request({
          effectId: "barreira-1",
          effectRank: 8,
          descriptors: ["energia"],
          innate: true,
          targetRole: "user",
          targetWill: 10,
        }),
        roller,
      ),
    ).toThrow("power nullify cannot target innate effect");
    expect(roller).not.toHaveBeenCalled();
  });

  it("keeps an incompatible descriptor blocked when Broad is not applied", () => {
    const target = {
      ...request().targetEffect,
      effectId: "escudo-de-fogo",
      descriptors: ["fogo"],
    };
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerNullify(
        createStartedEncounter(),
        requestWithBroadAuthorization(nullifyPower, target, {
          descriptor: "energia",
          effectIds: ["escudo-de-fogo"],
        }),
        roller,
      ),
    ).toThrow("power nullify descriptors do not match target effect");
    expect(roller).not.toHaveBeenCalled();
  });

  it("allows a Broad target only with explicit master authorization", () => {
    const target = {
      ...request().targetEffect,
      effectId: "escudo-de-fogo",
      descriptors: ["fogo"],
    };
    const roller = vi
      .fn()
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(1);

    const result = executePowerNullify(
      createStartedEncounter(),
      requestWithBroadAuthorization(broadPower, target, {
        descriptor: "magia",
        effectIds: ["escudo-de-fogo"],
      }),
      roller,
    );

    expect(result.outcome).toBe("nullified");
    expect(roller).toHaveBeenCalledTimes(3);
  });

  it("rejects an incompatible Broad target without authorization", () => {
    const target = {
      ...request().targetEffect,
      effectId: "escudo-de-fogo",
      descriptors: ["fogo"],
    };
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerNullify(
        createStartedEncounter(),
        requestWithPower(broadPower, target),
        roller,
      ),
    ).toThrow("power nullify requires explicit Broad authorization");
    expect(roller).not.toHaveBeenCalled();
  });

  it("does not require Broad authorization for an exact descriptor", () => {
    const target = {
      ...request().targetEffect,
      descriptors: ["magia"],
    };

    expect(
      executePowerNullify(
        createStartedEncounter(),
        requestWithPower(broadPower, target),
        vi
          .fn()
          .mockReturnValueOnce(15)
          .mockReturnValueOnce(15)
          .mockReturnValueOnce(1),
      ).outcome,
    ).toBe("nullified");
  });

  it("validates Broad authorization even when the descriptor matches exactly", () => {
    const target = {
      ...request().targetEffect,
      descriptors: ["magia"],
    };
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerNullify(
        createStartedEncounter(),
        requestWithBroadAuthorization(broadPower, target, {
          descriptor: "tecnologia",
          effectIds: [target.effectId],
        }),
        roller,
      ),
    ).toThrow("power nullify broad descriptor must be declared by power");
    expect(roller).not.toHaveBeenCalled();
  });

  it.each([
    [
      "an empty descriptor",
      { descriptor: "", effectIds: ["escudo-de-fogo"] },
      "power nullify broad descriptor must not be empty",
    ],
    [
      "an empty effect list",
      { descriptor: "magia", effectIds: [] },
      "power nullify broad effect ids must not be empty",
    ],
    [
      "duplicate effect ids",
      {
        descriptor: "magia",
        effectIds: ["escudo-de-fogo", "escudo-de-fogo"],
      },
      "power nullify broad effect ids must be unique",
    ],
    [
      "an undeclared descriptor",
      { descriptor: "tecnologia", effectIds: ["escudo-de-fogo"] },
      "power nullify broad descriptor must be declared by power",
    ],
    [
      "an unauthorized effect id",
      { descriptor: "magia", effectIds: ["outro-efeito"] },
      "power nullify target effect is outside Broad authorization",
    ],
  ] as const)("rejects %s before rolling", (_case, authorization, message) => {
    const target = {
      ...request().targetEffect,
      effectId: "escudo-de-fogo",
      descriptors: ["fogo"],
    };
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerNullify(
        createStartedEncounter(),
        requestWithBroadAuthorization(broadPower, target, authorization),
        roller,
      ),
    ).toThrow(message);
    expect(roller).not.toHaveBeenCalled();
  });

  it("uses the alternate resistance independently for simultaneous targets", () => {
    const result = executePowerNullifySimultaneous(
      createStartedEncounter(),
      simultaneousRequest(
        [
          {
            effectId: "barreira-1",
            effectRank: 8,
            descriptors: ["energia"],
            innate: false,
            targetRole: "user",
            targetFortitude: 20,
          } as PowerNullifyTarget,
          {
            effectId: "manto-1",
            effectRank: 6,
            descriptors: ["energia"],
            innate: false,
            targetRole: "subject",
          },
        ],
        alternateResistanceSimultaneousPower,
      ),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(1),
    );

    expect(result.targets.map((target) => target.targetResistance)).toEqual([
      20, 6,
    ]);
    expect(result.targets.map((target) => target.targetResistanceKind)).toEqual(
      ["fortitude", "effect-rank"],
    );
  });

  it("requires the Nullify effect in the composed attack", () => {
    const invalid = request();
    invalid.use.rule = { effectId: "outro-efeito", actionType: "standard" };

    expect(() =>
      executePowerNullify(createStartedEncounter(), invalid, () => 15),
    ).toThrow("power nullify use must target the nulificar effect");
  });

  it("requires the composed attack to spend a standard action", () => {
    const invalid = request();
    invalid.use.rule = { effectId: "nulificar", actionType: "move" };
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullify(createStartedEncounter(), invalid, roller),
    ).toThrow("power nullify requires standard action");
    expect(roller).not.toHaveBeenCalled();
  });

  it.each([
    ["range", { range: "perto" }, "power nullify requires distance range"],
    [
      "action",
      { action: "movimento" },
      "power nullify requires standard action",
    ],
  ] as const)(
    "rejects a non-%s configured profile before rolling",
    (_field, option, message) => {
      const roller = vi.fn(() => 15);
      const invalid = request();
      invalid.use.power = {
        ...nullifyPower,
        effectOptions: { nulificar: option },
      };

      expect(() =>
        executePowerNullify(createStartedEncounter(), invalid, roller),
      ).toThrow(message);
      expect(roller).not.toHaveBeenCalled();
    },
  );
});

describe("power nullify retry", () => {
  function failedNullify(secondRoll: number) {
    return executePowerNullify(
      createStartedEncounter(),
      request(),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(secondRoll),
    );
  }

  it("rejects a retry after an attack miss", () => {
    const failed = executePowerNullify(
      createStartedEncounter(),
      request(),
      () => 1,
    );
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifyRetry(
        failed.attack.execution.encounter,
        createSessionWithActor(),
        {
          participantId: "hero-1",
          turnKey: "1:hero-1",
          failedUse: failed,
          use: request(),
        },
        roller,
      ),
    ).toThrow("power nullify retry requires two or more degrees of failure");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects a retry after only one degree of opposed failure", () => {
    const failed = failedNullify(15);

    expect(failed.counter?.first.degree).toBe(-1);
    expect(() =>
      executePowerNullifyRetry(
        failed.attack.execution.encounter,
        createSessionWithActor(),
        {
          participantId: "hero-1",
          turnKey: "1:hero-1",
          failedUse: failed,
          use: request(),
        },
        vi.fn(() => 20),
      ),
    ).toThrow("power nullify retry requires two or more degrees of failure");
  });

  it("spends one Extra Effort and performs a standard Nullify retry", () => {
    const failed = failedNullify(16);
    const encounter = advanceToNextActor(failed.attack.execution.encounter);
    const session = createSessionWithActor();
    const currentTurnKey = `${encounter.round}:${encounter.activeParticipantId}`;

    expect(failed.counter?.first.degree).toBe(-2);

    const result = executePowerNullifyRetry(
      encounter,
      session,
      {
        participantId: "hero-1",
        turnKey: currentTurnKey,
        failedUse: failed,
        use: request(),
      },
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(1),
    );

    expect(result.authorization).toEqual({
      type: "use-extra-effort",
      participantId: "hero-1",
      turnKey: currentTurnKey,
      benefit: "nullify-retry",
    });
    expect(result.use.outcome).toBe("nullified");
    expect(result.use.attack.execution.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    });
    expect(result.session.participants["hero-1"].extraEffort).toEqual({
      usedTurnKey: currentTurnKey,
      pendingFatigue: 1,
    });
  });

  it("allows an Effortless retry without a session Extra Effort record", () => {
    const failed = failedNullify(16);
    const encounter = advanceToNextActor(failed.attack.execution.encounter);
    const session = createSessionState();
    const roller = vi
      .fn()
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(1);

    const result = executePowerNullifyRetry(
      encounter,
      session,
      {
        participantId: "hero-1",
        turnKey: `${encounter.round}:${encounter.activeParticipantId}`,
        failedUse: failed,
        use: requestWithPower(effortlessPower),
      },
      roller,
    );

    expect(result.authorization).toBeNull();
    expect(result.use.outcome).toBe("nullified");
    expect(result.session).toEqual(session);
    expect(roller).toHaveBeenCalledTimes(3);
  });

  it("still requires the standard action when Effortless is present", () => {
    const failed = failedNullify(16);
    const encounter = advanceToNextActor(failed.attack.execution.encounter);
    const exhausted = applyEncounterEvent(encounter, {
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    }).state;
    const session = createSessionState();
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifyRetry(
        exhausted,
        session,
        {
          participantId: "hero-1",
          turnKey: `${exhausted.round}:${exhausted.activeParticipantId}`,
          failedUse: failed,
          use: requestWithPower(effortlessPower),
        },
        roller,
      ),
    ).toThrow("standard action has no remaining balance");
    expect(roller).not.toHaveBeenCalled();
    expect(session).toEqual(createSessionState());
  });

  it("requires the same subject and scene before rolling", () => {
    const failed = failedNullify(16);
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifyRetry(
        createStartedEncounter("encounter-2"),
        createSessionWithActor(),
        {
          participantId: "hero-1",
          turnKey: "1:hero-1",
          failedUse: failed,
          use: request(),
        },
        roller,
      ),
    ).toThrow("power nullify retry requires the same subject and scene");
    expect(roller).not.toHaveBeenCalled();
  });

  it("does not turn Retry into an additional standard action", () => {
    const failed = failedNullify(16);
    const session = createSessionWithActor();
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifyRetry(
        failed.attack.execution.encounter,
        session,
        {
          participantId: "hero-1",
          turnKey: "1:hero-1",
          failedUse: failed,
          use: request(),
        },
        roller,
      ),
    ).toThrow("standard action has no remaining balance");
    expect(roller).not.toHaveBeenCalled();
    expect(session.participants["hero-1"].extraEffort).toEqual({
      usedTurnKey: null,
      pendingFatigue: 0,
    });
  });

  it("rejects a different subject in the same scene before rolling", () => {
    const failed = failedNullify(16);
    const invalidUse = request();
    invalidUse.use.targetId = "villain-2";
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifyRetry(
        failed.attack.execution.encounter,
        createSessionWithActor(),
        {
          participantId: "hero-1",
          turnKey: "1:hero-1",
          failedUse: failed,
          use: invalidUse,
        },
        roller,
      ),
    ).toThrow("power nullify retry requires the same subject and scene");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects a duplicate retry in the same turn before rolling", () => {
    const failed = failedNullify(16);
    const encounter = advanceToNextActor(failed.attack.execution.encounter);
    const currentTurnKey = `${encounter.round}:${encounter.activeParticipantId}`;
    const first = executePowerNullifyRetry(
      encounter,
      createSessionWithActor(),
      {
        participantId: "hero-1",
        turnKey: currentTurnKey,
        failedUse: failed,
        use: request(),
      },
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(1),
    );
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifyRetry(
        first.use.attack.execution.encounter,
        first.session,
        {
          participantId: "hero-1",
          turnKey: currentTurnKey,
          failedUse: failed,
          use: request(),
        },
        roller,
      ),
    ).toThrow("extra effort already used this turn");
    expect(roller).not.toHaveBeenCalled();
  });
});

describe("power nullify simultaneous", () => {
  const targets = [
    {
      effectId: "barreira-1",
      effectRank: 8,
      descriptors: ["energia"],
      innate: false,
      targetRole: "user" as const,
      targetWill: 10,
    },
    {
      effectId: "velocidade-1",
      effectRank: 6,
      descriptors: ["energia"],
      innate: false,
      targetRole: "subject" as const,
    },
  ];

  it("requires the Simultaneous modifier before rolling", () => {
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifySimultaneous(
        createStartedEncounter(),
        simultaneousRequest(targets, nullifyPower),
        roller,
      ),
    ).toThrow("power nullify simultaneous requires simultaneous modifier");
    expect(roller).not.toHaveBeenCalled();
  });

  it("requires an explicit available effect set when Precise is applied", () => {
    const precisePower: Power = {
      ...simultaneousPower,
      modifiers: [
        ...simultaneousPower.modifiers,
        {
          id: "preciso-nulificar-1",
          modifierId: preciseModifier.id,
          modifier: preciseModifier,
          appliesTo: ["nulificar"],
        },
      ],
    };
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifySimultaneous(
        createStartedEncounter(),
        simultaneousRequest([targets[0]], precisePower),
        roller,
      ),
    ).toThrow("power nullify precise requires available effect ids");
    expect(roller).not.toHaveBeenCalled();
  });

  it("allows Precise to choose a subset of available effects", () => {
    const precisePower: Power = {
      ...simultaneousPower,
      modifiers: [
        ...simultaneousPower.modifiers,
        {
          id: "preciso-nulificar-1",
          modifierId: preciseModifier.id,
          modifier: preciseModifier,
          appliesTo: ["nulificar"],
        },
      ],
    };

    const result = executePowerNullifySimultaneous(
      createStartedEncounter(),
      simultaneousRequest([targets[0]], precisePower, undefined, [
        "barreira-1",
        "velocidade-1",
      ]),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(1),
    );

    expect(result.targets.map((target) => target.target.effectId)).toEqual([
      "barreira-1",
    ]);
  });

  it("rejects a partial selection without Precise when availability is known", () => {
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifySimultaneous(
        createStartedEncounter(),
        simultaneousRequest([targets[0]], simultaneousPower, undefined, [
          "barreira-1",
          "velocidade-1",
        ]),
        roller,
      ),
    ).toThrow("power nullify simultaneous requires complete effect set");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects a selected effect id outside the available set", () => {
    const precisePower: Power = {
      ...simultaneousPower,
      modifiers: [
        ...simultaneousPower.modifiers,
        {
          id: "preciso-nulificar-1",
          modifierId: preciseModifier.id,
          modifier: preciseModifier,
          appliesTo: ["nulificar"],
        },
      ],
    };
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifySimultaneous(
        createStartedEncounter(),
        simultaneousRequest([targets[1]], precisePower, undefined, [
          "barreira-1",
        ]),
        roller,
      ),
    ).toThrow("power nullify precise target effect ids must be available");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects duplicate available effect ids before rolling", () => {
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifySimultaneous(
        createStartedEncounter(),
        simultaneousRequest(targets, simultaneousPower, undefined, [
          "barreira-1",
          "barreira-1",
        ]),
        roller,
      ),
    ).toThrow("power nullify precise available effect ids must be unique");
    expect(roller).not.toHaveBeenCalled();
  });

  it("accepts the complete available effect set without Precise", () => {
    const result = executePowerNullifySimultaneous(
      createStartedEncounter(),
      simultaneousRequest(targets, simultaneousPower, undefined, [
        "barreira-1",
        "velocidade-1",
      ]),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(20),
    );

    expect(result.targets).toHaveLength(2);
  });

  it("requires the simultaneous attack to spend a standard action", () => {
    const invalid = simultaneousRequest(targets);
    invalid.use.rule = { effectId: "nulificar", actionType: "move" };
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifySimultaneous(
        createStartedEncounter(),
        invalid,
        roller,
      ),
    ).toThrow("power nullify requires standard action");
    expect(roller).not.toHaveBeenCalled();
  });

  it.each([
    [
      "an empty target list",
      [],
      "power nullify simultaneous targets must not be empty",
    ],
    [
      "duplicate effect ids",
      [targets[0], targets[0]],
      "power nullify simultaneous target effect ids must be unique",
    ],
    [
      "an innate target",
      [{ ...targets[0], innate: true }, targets[1]],
      "power nullify cannot target innate effect",
    ],
    [
      "an incompatible descriptor",
      [{ ...targets[0], descriptors: ["magia"] }, targets[1]],
      "power nullify descriptors do not match target effect",
    ],
  ] as const)("rejects %s before rolling", (_case, invalidTargets, message) => {
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifySimultaneous(
        createStartedEncounter(),
        simultaneousRequest(invalidTargets),
        roller,
      ),
    ).toThrow(message);
    expect(roller).not.toHaveBeenCalled();
  });

  it("makes one attack and no opposition when the attack misses", () => {
    const roller = vi.fn(() => 1);

    const result = executePowerNullifySimultaneous(
      createStartedEncounter(),
      simultaneousRequest(targets),
      roller,
    );

    expect(result.outcome).toBe("miss");
    expect(result.targets).toEqual([]);
    expect(result.attack.execution.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    });
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("hands off all explicit effects after a simultaneous attack miss", () => {
    const result = executePowerNullifySimultaneous(
      createStartedEncounter(),
      simultaneousRequest(targets, sideEffectSimultaneousPower),
      () => 1,
    );

    expect(result.sideEffect).toEqual({
      actorId: "hero-1",
      powerId: sideEffectSimultaneousPower.id,
      failure: "attack-miss",
      targets: [
        { targetId: "villain-1", effectId: "barreira-1" },
        { targetId: "villain-1", effectId: "velocidade-1" },
      ],
      modifierId: "efeito-colateral",
      adjudication: "pending",
    });
  });

  it("makes one attack and one opposed check per target", () => {
    const roller = vi
      .fn()
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(20);

    const result = executePowerNullifySimultaneous(
      createStartedEncounter(),
      simultaneousRequest(targets),
      roller,
    );

    expect(result.outcome).toBe("resolved");
    expect(result.targets).toHaveLength(2);
    expect(result.targets.map((target) => target.outcome)).toEqual([
      "nullified",
      "not-nullified",
    ]);
    expect(result.targets.map((target) => target.targetResistance)).toEqual([
      10, 6,
    ]);
    expect(result.attack.execution.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    });
    expect(roller).toHaveBeenCalledTimes(5);
  });

  it("aggregates only failed simultaneous oppositions for Side Effect", () => {
    const result = executePowerNullifySimultaneous(
      createStartedEncounter(),
      simultaneousRequest(targets, sideEffectSimultaneousPower),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(20),
    );

    expect(result.targets.map((target) => target.outcome)).toEqual([
      "nullified",
      "not-nullified",
    ]);
    expect(result.sideEffect).toEqual({
      actorId: "hero-1",
      powerId: sideEffectSimultaneousPower.id,
      failure: "opposition",
      targets: [{ targetId: "villain-1", effectId: "velocidade-1" }],
      modifierId: "efeito-colateral",
      adjudication: "pending",
    });
  });

  it("reports Randomize independently for each successful simultaneous target", () => {
    const roller = vi
      .fn()
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(20);

    const result = executePowerNullifySimultaneous(
      createStartedEncounter(),
      simultaneousRequest(targets, randomizeSimultaneousPower),
      roller,
    );

    expect(result.targets.map((target) => target.outcome)).toEqual([
      "randomized",
      "not-nullified",
    ]);
    expect(result.targets[0].randomizedEffect).toEqual({
      effectId: "barreira-1",
      effectUserId: "villain-1",
      targetId: "villain-1",
      targetRole: "user",
      powerId: randomizeSimultaneousPower.id,
      modifierId: "incontrolavel",
    });
    expect(result.targets[1].randomizedEffect).toBeUndefined();
  });

  it("preserves the encounter and request when resolving targets", () => {
    const encounter = createStartedEncounter();
    const request = simultaneousRequest(targets);
    const encounterSnapshot = structuredClone(encounter);
    const requestSnapshot = structuredClone(request);

    executePowerNullifySimultaneous(
      encounter,
      request,
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(20),
    );

    expect(encounter).toEqual(encounterSnapshot);
    expect(request).toEqual(requestSnapshot);
  });

  it("allows Broad authorization for every explicitly approved simultaneous target", () => {
    const broadTargets = targets.map((target, index) => ({
      ...target,
      effectId: `efeito-amplo-${index + 1}`,
      descriptors: [index === 0 ? "fogo" : "tecnologia"],
    }));
    const roller = vi
      .fn()
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(20);

    const result = executePowerNullifySimultaneous(
      createStartedEncounter(),
      simultaneousRequest(broadTargets, broadSimultaneousPower, {
        descriptor: "magia",
        effectIds: ["efeito-amplo-1", "efeito-amplo-2"],
      }),
      roller,
    );

    expect(result.targets.map((target) => target.outcome)).toEqual([
      "nullified",
      "not-nullified",
    ]);
    expect(roller).toHaveBeenCalledTimes(5);
  });

  it("rejects a simultaneous target outside Broad authorization before rolling", () => {
    const broadTargets = targets.map((target, index) => ({
      ...target,
      effectId: `efeito-amplo-${index + 1}`,
      descriptors: ["fogo"],
    }));
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifySimultaneous(
        createStartedEncounter(),
        simultaneousRequest(broadTargets, broadSimultaneousPower, {
          descriptor: "magia",
          effectIds: ["efeito-amplo-1"],
        }),
        roller,
      ),
    ).toThrow("power nullify target effect is outside Broad authorization");
    expect(roller).not.toHaveBeenCalled();
  });
});

describe("power nullify area", () => {
  const targets: PowerNullifyAreaUseRequest["targets"] = [
    {
      targetId: "villain-1",
      targetEffect: {
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: ["energia"],
        innate: false,
        targetRole: "user",
        targetWill: 10,
      },
    },
    {
      targetId: "villain-2",
      targetEffect: {
        effectId: "velocidade-1",
        effectRank: 6,
        descriptors: ["energia"],
        innate: false,
        targetRole: "subject",
      },
    },
    { targetId: "hero-2" },
  ];

  it("echoes chosen-area for a non-instant Area Nullify", () => {
    const roller = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(20);

    const result = executePowerNullifyArea(
      createStartedEncounter(),
      areaDurationRequest(nonInstantAreaPower, "chosen-area"),
      roller,
    );

    expect((result as unknown as { durationMode?: string }).durationMode).toBe(
      "chosen-area",
    );
    expect(result.powerCheck.d20).toBe(15);
  });

  it("resolves a Cloud linger without spending another action or rerolling activation", () => {
    const encounter = createStartedEncounter();
    const activation = executePowerNullifyArea(
      encounter,
      areaRequest(targets.slice(0, 1), areaPower, ["villain-1"]),
      () => 15,
    );
    const actionBudget = activation.encounter.actionsByParticipant["hero-1"];

    const linger = executePowerNullifyAreaLinger(
      activation.encounter,
      areaRequest(targets.slice(0, 1), areaPower, ["villain-1"]),
      activation.powerCheck,
      () => 1,
    );

    expect(linger.action).toBeUndefined();
    expect(linger.powerCheck).toEqual(activation.powerCheck);
    expect(linger.encounter.actionsByParticipant["hero-1"]).toEqual(
      actionBudget,
    );
    expect(linger.targets[0]?.outcome).toBe("nullified");
  });

  it("echoes initial-targets for a non-instant Area Nullify", () => {
    const result = executePowerNullifyArea(
      createStartedEncounter(),
      areaDurationRequest(nonInstantAreaPower, "initial-targets"),
      () => 20,
    );

    expect((result as unknown as { durationMode?: string }).durationMode).toBe(
      "initial-targets",
    );
  });

  it("requires a duration mode for non-instant Area Nullify", () => {
    const encounter = createStartedEncounter();
    const encounterSnapshot = JSON.stringify(encounter);
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifyArea(
        encounter,
        areaDurationRequest(nonInstantAreaPower),
        roller,
      ),
    ).toThrow("power nullify area non-instant duration requires duration mode");
    expect(roller).not.toHaveBeenCalled();
    expect(JSON.stringify(encounter)).toBe(encounterSnapshot);
  });

  it("rejects a duration mode on instant Area Nullify", () => {
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifyArea(
        createStartedEncounter(),
        areaDurationRequest(areaPower, "chosen-area"),
        roller,
      ),
    ).toThrow("power nullify area duration mode requires non-instant duration");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects an unknown duration mode before rolling", () => {
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifyArea(
        createStartedEncounter(),
        areaDurationRequest(nonInstantAreaPower, "moving-area"),
        roller,
      ),
    ).toThrow(
      "power nullify area duration mode must be chosen-area or initial-targets",
    );
    expect(roller).not.toHaveBeenCalled();
  });

  it("requires the Area modifier before rolling", () => {
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifyArea(
        createStartedEncounter(),
        areaRequest(targets, nullifyPower),
        roller,
      ),
    ).toThrow("power nullify area requires area modifier");
    expect(roller).not.toHaveBeenCalled();
  });

  it("uses one shared power check and leaves targets without effects unaffected", () => {
    const roller = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(1);

    const result = executePowerNullifyArea(
      createStartedEncounter(),
      areaRequest(targets.slice(0, 1).concat({ targetId: "hero-2" })),
      roller,
    );

    expect(result.powerCheck).toEqual({
      d20: 15,
      modifiers: [{ label: "Graduação de Nulificar", value: 5 }],
      modifierTotal: 5,
      total: 20,
    });
    expect(result.targets.map((target) => target.outcome)).toEqual([
      "nullified",
      "unaffected",
    ]);
    expect(result.targets[1].counter).toBeNull();
    expect(result.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    });
    expect(roller).toHaveBeenCalledTimes(2);
  });

  it("resolves each eligible target against the same power check independently", () => {
    const roller = vi
      .fn()
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(20);

    const result = executePowerNullifyArea(
      createStartedEncounter(),
      areaRequest(targets.slice(0, 2)),
      roller,
    );

    expect(result.targets.map((target) => target.outcome)).toEqual([
      "nullified",
      "not-nullified",
    ]);
    expect(
      result.targets.map((target) => target.counter?.first.request.d20),
    ).toEqual([15, 15]);
    expect(
      result.targets.map((target) => target.counter?.second.request.d20),
    ).toEqual([1, 20]);
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
    expect(roller).toHaveBeenCalledTimes(3);
  });

  it("resolves Dodge per selected Burst target and halves only successful targets", () => {
    const dodgeTargets = targets.slice(0, 2).map((target) => {
      const targetEffect = { ...target.targetEffect! };
      delete targetEffect.targetWill;
      delete targetEffect.targetFortitude;
      return {
        ...target,
        targetEffect: {
          ...targetEffect,
          targetCharacter: {
            character: {
              attributes: [{ id: "AGI", value: 0 }],
              defenses: {
                aparar: 0,
                esquiva: 5,
                fortitude: 0,
                resistencia: 0,
                vontade: 0,
              },
            },
          },
        },
      };
    });
    const roller = vi
      .fn()
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(9)
      .mockReturnValueOnce(1);

    const result = executePowerNullifyArea(
      createStartedEncounter(),
      {
        ...areaRequest(dodgeTargets),
        selectionMode: "geometry",
        selectedTargetIds: dodgeTargets.map((target) => target.targetId),
      },
      roller,
    );

    expect(result.targets.map((target) => target.dodge?.outcome)).toEqual([
      "dodged",
      "failed",
    ]);
    expect(
      result.targets.map((target) => target.dodge?.effectiveEffectRank),
    ).toEqual([2, 5]);
    expect(
      result.targets.map(
        (target) => target.counter?.first.request.modifiers[0],
      ),
    ).toEqual([
      { label: "Graduação de Nulificar", value: 2 },
      { label: "Graduação de Nulificar", value: 5 },
    ]);
    expect(result.targets[0]?.dodge).toMatchObject({
      d20: 10,
      modifierTotal: 5,
      total: 15,
      dc: 15,
      effectRank: 5,
      effectiveEffectRank: 2,
    });
    expect(result.powerCheck.d20).toBe(15);
    expect(roller).toHaveBeenCalledTimes(5);
  });

  it.each([[1, 2, 8], [2, 5, 5]] as const)("applies Evasion rank %s to the real Shape Perception Dodge", (ranks, bonus, die) => {
    const targetEffect = { ...targets[0]!.targetEffect! };
    delete targetEffect.targetWill;
    delete targetEffect.targetFortitude;
    const perceptionTarget = {
      ...targets[0]!,
      targetEffect: {
        ...targetEffect,
        targetCharacter: {
          character: {
            attributes: [{ id: "AGI", value: 0 }],
            advantages: [{ id: "evasion", advantageId: "esquiva_aprimorada", ranks }],
            defenses: {
              aparar: 0,
              esquiva: 5,
              fortitude: 0,
              resistencia: 0,
              vontade: 0,
            },
          },
        },
      },
    };
    const roller = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(die);

    const result = executePowerNullifyArea(
      createStartedEncounter(),
      {
        ...areaRequest([perceptionTarget]),
        selectionMode: "perception",
        selectedTargetIds: [perceptionTarget.targetId],
      },
      roller,
    );

    expect(result.targets[0]?.dodge).toMatchObject({
      modifiers: [{ label: "Esquiva", value: 5 }, { label: "Evasão", value: bonus }],
      outcome: "dodged",
      effectRank: 5,
      effectiveEffectRank: 0,
    });
    expect(result.targets[0]?.outcome).toBe("unaffected");
    expect(result.targets[0]?.targetResistance).toBeNull();
    expect(result.targets[0]?.counter).toBeNull();
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
    expect(roller).toHaveBeenCalledTimes(2);
  });

  it("keeps the full effect rank after a Shape Perception Dodge failure", () => {
    const targetEffect = { ...targets[0]!.targetEffect! };
    delete targetEffect.targetWill;
    delete targetEffect.targetFortitude;
    const perceptionTarget = {
      ...targets[0]!,
      targetEffect: {
        ...targetEffect,
        targetCharacter: {
          character: {
            attributes: [{ id: "AGI", value: 0 }],
            defenses: {
              aparar: 0,
              esquiva: 5,
              fortitude: 0,
              resistencia: 0,
              vontade: 0,
            },
          },
        },
      },
    };
    const roller = vi
      .fn()
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(1);

    const result = executePowerNullifyArea(
      createStartedEncounter(),
      {
        ...areaRequest([perceptionTarget]),
        selectionMode: "perception",
        selectedTargetIds: [perceptionTarget.targetId],
      },
      roller,
    );

    expect(result.targets[0]?.dodge).toMatchObject({
      outcome: "failed",
      effectiveEffectRank: 5,
    });
    expect(result.targets[0]?.counter?.first.request.modifiers[0]).toEqual({
      label: "Graduação de Nulificar",
      value: 5,
    });
    expect(result.targets[0]?.outcome).toBe("nullified");
    expect(roller).toHaveBeenCalledTimes(3);
  });

  it("rejects geometry without an authorized target character before rolling or spending action", () => {
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifyArea(
        createStartedEncounter(),
        {
          ...areaRequest(targets.slice(0, 1)),
          selectionMode: "geometry",
          selectedTargetIds: [targets[0]!.targetId],
        },
        roller,
      ),
    ).toThrow(/character|Dodge/i);
    expect(roller).not.toHaveBeenCalled();
  });

  it("aggregates only failed selected Area targets for Side Effect", () => {
    const areaTargets: PowerNullifyAreaUseRequest["targets"] = [
      targets[0],
      { targetId: "villain-2" },
      {
        targetId: "hero-2",
        targetEffect: {
          effectId: "velocidade-1",
          effectRank: 6,
          descriptors: ["energia"],
          innate: false,
          targetRole: "subject",
        },
      },
    ];
    const result = executePowerNullifyArea(
      createStartedEncounter(),
      areaRequest(areaTargets, sideEffectSelectiveAreaPower, [
        "villain-1",
        "villain-2",
      ]),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(20),
    );

    expect(result.targets.map((target) => target.outcome)).toEqual([
      "not-nullified",
      "unaffected",
      "not-selected",
    ]);
    expect(result.sideEffect).toEqual({
      actorId: "hero-1",
      powerId: sideEffectSelectiveAreaPower.id,
      failure: "opposition",
      targets: [{ targetId: "villain-1", effectId: "barreira-1" }],
      modifierId: "efeito-colateral",
      adjudication: "pending",
    });
  });

  it("hands off successful targets to Randomize without creating concentration", () => {
    const result = executePowerNullifyArea(
      createStartedEncounter(),
      areaRequest(targets.slice(0, 2), randomizeAreaPower),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(20),
    );

    expect(result.targets[0].outcome).toBe("randomized");
    expect(result.targets[0].randomizedEffect).toEqual({
      effectId: "barreira-1",
      effectUserId: "villain-1",
      targetId: "villain-1",
      targetRole: "user",
      powerId: randomizeAreaPower.id,
      modifierId: "incontrolavel",
    });
    expect(result.targets[0]).not.toHaveProperty("concentration");
  });

  it("requires an explicit selection when Selective is applied", () => {
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifyArea(
        createStartedEncounter(),
        areaRequest(targets.slice(0, 2), selectiveAreaPower),
        roller,
      ),
    ).toThrow("power nullify area selective requires selected target ids");
    expect(roller).not.toHaveBeenCalled();
  });

  it("keeps selected targets and excludes the others without opposition", () => {
    const roller = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(1);

    const result = executePowerNullifyArea(
      createStartedEncounter(),
      areaRequest(targets.slice(0, 2), selectiveAreaPower, ["villain-1"]),
      roller,
    );

    expect(result.targets.map((target) => target.selected)).toEqual([
      true,
      false,
    ]);
    expect(result.targets.map((target) => target.outcome)).toEqual([
      "nullified",
      "not-selected",
    ]);
    expect(result.targets[1].targetResistance).toBeNull();
    expect(result.targets[1].counter).toBeNull();
    expect(roller).toHaveBeenCalledTimes(2);
  });

  it("accepts a server-derived geometry selection for a non-selective Area", () => {
    const geometryTarget = {
      ...targets[0]!,
      targetEffect: {
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: ["energia"],
        innate: false,
        targetRole: "user" as const,
        targetCharacter: {
          character: {
            attributes: [{ id: "AGI", value: 0 }],
            defenses: {
              aparar: 0,
              esquiva: 0,
              fortitude: 0,
              resistencia: 0,
              vontade: 0,
            },
          },
        },
      },
    };
    const roller = vi
      .fn()
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(1);
    const request = {
      ...areaRequest([geometryTarget, targets[1]!], areaPower, ["villain-1"]),
      selectionMode: "geometry",
    } as unknown as PowerNullifyAreaUseRequest;

    const result = executePowerNullifyArea(
      createStartedEncounter(),
      request,
      roller,
    );

    expect(result.targets.map((target) => target.outcome)).toEqual([
      "nullified",
      "not-selected",
    ]);
    expect(roller).toHaveBeenCalledTimes(3);
  });

  it("keeps unaffected distinct when a selected target has no eligible effect", () => {
    const result = executePowerNullifyArea(
      createStartedEncounter(),
      areaRequest(
        [{ targetId: "villain-1" }, { ...targets[0], targetId: "villain-2" }],
        selectiveAreaPower,
        ["villain-1", "villain-2"],
      ),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(1),
    );

    expect(result.targets.map((target) => target.outcome)).toEqual([
      "unaffected",
      "nullified",
    ]);
  });

  it("rejects a partial explicit selection without Selective", () => {
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifyArea(
        createStartedEncounter(),
        areaRequest(targets.slice(0, 2), areaPower, ["villain-1"]),
        roller,
      ),
    ).toThrow("power nullify area selection requires selective modifier");
    expect(roller).not.toHaveBeenCalled();
  });

  it.each([
    [
      "duplicate selected ids",
      ["villain-1", "villain-1"],
      "power nullify area selected target ids must be unique",
    ],
    [
      "an unknown selected id",
      ["missing-1"],
      "power nullify area selected target id must be in targets",
    ],
  ] as const)(
    "rejects %s before rolling",
    (_case, selectedTargetIds, message) => {
      const roller = vi.fn(() => 20);

      expect(() =>
        executePowerNullifyArea(
          createStartedEncounter(),
          areaRequest(
            targets.slice(0, 2),
            selectiveAreaPower,
            selectedTargetIds,
          ),
          roller,
        ),
      ).toThrow(message);
      expect(roller).not.toHaveBeenCalled();
    },
  );

  it.each([
    [
      "Simultaneous",
      {
        ...areaPower,
        modifiers: [
          ...areaPower.modifiers,
          {
            id: "simultaneo-1",
            modifierId: simultaneousModifier.id,
            modifier: simultaneousModifier,
            appliesTo: ["nulificar"],
          },
        ],
      },
      "power nullify area cannot combine with simultaneous",
    ],
    [
      "Concentration",
      {
        ...areaPower,
        modifiers: [
          ...areaPower.modifiers,
          {
            id: "concentracao-nulificar-1",
            modifierId: concentrationModifier.id,
            modifier: concentrationModifier,
            appliesTo: ["nulificar"],
          },
        ],
      },
      "power nullify area cannot combine with concentration",
    ],
  ] as const)(
    "rejects unsupported %s composition before rolling",
    (_name, power, message) => {
      const roller = vi.fn(() => 20);

      expect(() =>
        executePowerNullifyArea(
          createStartedEncounter(),
          areaRequest(targets.slice(0, 1), power as unknown as Power),
          roller,
        ),
      ).toThrow(message);
      expect(roller).not.toHaveBeenCalled();
    },
  );

  it("checks the standard action budget before rolling", () => {
    const spent = applyEncounterEvent(createStartedEncounter(), {
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    }).state;
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifyArea(spent, areaRequest(targets.slice(0, 1)), roller),
    ).toThrow("standard action");
    expect(roller).not.toHaveBeenCalled();
  });

  it("resolves Range Perception Area without an attack or Dodge check", () => {
    const roller = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(20);

    const result = executePowerNullifyArea(
      createStartedEncounter(),
      {
        ...areaRequest(
          [
            {
              targetId: "villain-1",
              targetEffect: {
                effectId: "barreira-1",
                effectRank: 8,
                descriptors: ["energia"],
                innate: false,
                targetRole: "user",
                targetWill: 10,
              },
            },
          ],
          rangePerceptionAreaPower,
          ["villain-1"],
        ),
        selectionMode: "range-perception" as const,
      },
      roller,
    );

    expect(result.targets[0]?.dodge).toBeUndefined();
    expect(result.targets[0]?.targetResistance).toBe(10);
    expect(roller).toHaveBeenCalledTimes(2);
    expect(result.encounter.actionsByParticipant["hero-1"]?.standard).toBe(0);
  });

  it("requires the dedicated Range Perception selection mode", () => {
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifyArea(
        createStartedEncounter(),
        areaRequest(
          [
            {
              targetId: "villain-1",
              targetEffect: {
                effectId: "barreira-1",
                effectRank: 8,
                descriptors: ["energia"],
                innate: false,
                targetRole: "user",
                targetWill: 10,
              },
            },
          ],
          rangePerceptionAreaPower,
          ["villain-1"],
        ),
        roller,
      ),
    ).toThrow(/range-perception|perception range/i);
    expect(roller).not.toHaveBeenCalled();
  });

  it.each([
    [
      "an empty target list",
      [],
      "power nullify area targets must not be empty",
    ],
    [
      "duplicate target ids",
      [targets[0], targets[0]],
      "power nullify area target ids must be unique",
    ],
  ] as const)("rejects %s before rolling", (_case, invalidTargets, message) => {
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifyArea(
        createStartedEncounter(),
        areaRequest(invalidTargets),
        roller,
      ),
    ).toThrow(message);
    expect(roller).not.toHaveBeenCalled();
  });
});
