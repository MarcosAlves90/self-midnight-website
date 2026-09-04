import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import { createSessionState } from "../../session-state";
import type { Effect, Power } from "../../powers";
import { executePowerSavingThrowWithAffliction } from "./execute-power-saving-affliction";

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
}

describe("executePowerSavingThrowWithAffliction", () => {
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

  it("uses the default resistance and first catalog options", () => {
    const defaultPower = { ...power, effectOptions: undefined };

    const result = executePowerSavingThrowWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      { ...request(), use: { ...request().use, power: defaultPower } },
      () => 5,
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
