import { describe, expect, it, vi } from "vitest";

import { applyEncounterEvent, createEncounterState } from "../../encounter-state";
import { createSessionState } from "../../session-state";
import type { Effect, ModifierInstance, Power } from "../../powers";
import { createAfflictionStages } from "./execute-power-saving-affliction";
import {
  executeSecondaryPowerAttackWithAffliction,
  type SecondaryAfflictionRequest,
} from "./execute-secondary-power-attack-affliction";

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

const secondaryPower: Power = {
  id: "secondary-affliction-power",
  name: "Laço retardado",
  effects: [effect],
  rank: 5,
  descriptors: [],
  modifiers: [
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
  effectOptions: {
    aflicao: {
      aflicaoResistencia: "vontade",
      aflicaoGrau1: "tonto",
      aflicaoGrau2: "atordoado",
      aflicaoGrau3: "incapacitado",
    },
  },
};

function request(): SecondaryAfflictionRequest {
  const stages = createAfflictionStages(
    secondaryPower,
    "aflicao",
    "villain-1",
    "secondary-1",
  );

  return {
    use: {
      power: secondaryPower,
      actorId: "hero-1",
      targetId: "villain-1",
      rule: { effectId: "aflicao", actionType: "standard" },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
    },
    resistanceModifiers: [],
    conditionInstanceIdPrefix: "secondary-1",
    save: stages.save,
    stages: stages.stages,
    initialTurnKey: "1:hero-1",
  };
}

describe("executeSecondaryPowerAttackWithAffliction", () => {
  it.each([[14, "failed", 3], [15, "resisted", null]] as const)(
    "only applies the worst delayed condition to a minion on failure (%s)",
    (die, outcome, degree) => {
      const encounter = applyEncounterEvent(createEncounterState("encounter"), {
        type: "add-participant", participant: { id: "villain-1", label: "Minion", initiative: 0 },
      }).state;
      const roller = vi.fn(() => die);
      const result = executeSecondaryPowerAttackWithAffliction(
        createSessionState(), request(), roller, { ...encounter, minionParticipantIds: ["villain-1"] },
      );
      expect(result.resistance.check.total).toBe(die);
      expect(result.resistance.outcome).toBe(outcome);
      expect(result.application.stage?.failureDegree ?? null).toBe(degree);
      expect(roller).toHaveBeenCalledTimes(1);
    },
  );

  it("resolves one delayed Affliction resistance without a new attack", () => {
    const session = createSessionState();
    const roller = vi.fn(() => 9);
    const secondary = request();

    const result = executeSecondaryPowerAttackWithAffliction(
      session,
      secondary,
      roller,
    );

    expect(result.request).toBe(secondary);
    expect(result.resistance.request.save).toBe("vontade");
    expect(result.resistance.outcome).toBe("failed");
    expect(result.application.stage?.condition.conditionId).toBe("atordoado");
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("uses a split effect rank when the delayed request carries one", () => {
    const secondary = {
      ...request(),
      effectRank: 2,
    } as SecondaryAfflictionRequest;
    const roller = vi.fn(() => 10);

    const result = executeSecondaryPowerAttackWithAffliction(
      createSessionState(),
      secondary,
      roller,
    );

    expect(result.resistance.request.difficulty.value).toBe(12);
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("requires the Secondary Effect modifier before rolling", () => {
    const secondary = request();
    const invalidRequest = {
      ...secondary,
      use: {
        ...secondary.use,
        power: { ...secondaryPower, modifiers: [] },
      },
    } as SecondaryAfflictionRequest;
    const roller = vi.fn(() => 10);

    expect(() =>
      executeSecondaryPowerAttackWithAffliction(
        createSessionState(),
        invalidRequest,
        roller,
      ),
    ).toThrow("requires efeito-secundario");
    expect(roller).not.toHaveBeenCalled();
  });
});
