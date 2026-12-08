import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  type EncounterState,
  createEncounterState,
} from "../../encounter-state";
import { applySessionEvent, createSessionState } from "../../session-state";
import type { Effect, ModifierInstance, Power } from "../../powers";
import { executePowerAttackWithAffliction } from "./execute-power-attack-affliction";
import {
  executePowerAfflictionConcentrationMaintenance,
  type PowerConcentrationAffliction,
} from "./execute-concentration-power-affliction";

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

const power: Power = {
  id: "concentration-affliction-power-1",
  name: "Laço mental",
  effects: [effect],
  rank: 5,
  descriptors: [],
  modifiers: [concentrationModifier],
  effectOptions: {
    aflicao: {
      aflicaoResistencia: "vontade",
      aflicaoGrau1: "tonto",
      aflicaoGrau2: "atordoado",
      aflicaoGrau3: "incapacitado",
    },
  },
};

const targetCharacter = {
  attributes: [
    { id: "LUT", value: 4 },
    { id: "AGI", value: 5 },
    { id: "VIG", value: 3 },
    { id: "PRO", value: 2 },
  ],
  defenses: {
    aparar: 2,
    esquiva: 1,
    fortitude: 4,
    resistencia: 5,
    vontade: 3,
  },
};

function createStartedEncounter(): EncounterState {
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
      targetDefense: { label: "Esquiva", value: 10, kind: "defesa" as const },
    },
    resistanceModifiers: [],
    conditionInstanceIdPrefix: "attack-1",
  };
}

function advanceToNextHeroTurn(encounter: EncounterState): EncounterState {
  const afterVillain = applyEncounterEvent(encounter, {
    type: "advance-turn",
  }).state;
  return applyEncounterEvent(afterVillain, { type: "advance-turn" }).state;
}

function createInitialUse() {
  return executePowerAttackWithAffliction(
    createStartedEncounter(),
    createSessionState(),
    request(),
    vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(14),
  );
}

describe("executePowerAfflictionConcentrationMaintenance", () => {
  it.each([[14, "failed", 3], [15, "resisted", null]] as const)(
    "preserves the maintenance roll and only upgrades a failed minion save (%s)",
    (die, outcome, degree) => {
      const initial = createInitialUse();
      const next = advanceToNextHeroTurn(initial.encounter);
      const result = executePowerAfflictionConcentrationMaintenance(
        { ...next, minionParticipantIds: ["villain-1"] },
        initial.session, initial.concentration as PowerConcentrationAffliction, () => die,
      );
      expect(result.resistance.check.total).toBe(die);
      expect(result.resistance.outcome).toBe(outcome);
      expect(result.stage?.failureDegree ?? null).toBe(degree);
    },
  );

  it("maintains an active Affliction with one standard save and advances its turn key", () => {
    const initial = createInitialUse();
    const encounter = advanceToNextHeroTurn(initial.encounter);
    const rollD20 = vi.fn(() => 14);

    const result = executePowerAfflictionConcentrationMaintenance(
      encounter,
      initial.session,
      initial.concentration as PowerConcentrationAffliction,
      rollD20,
    );

    expect(rollD20).toHaveBeenCalledTimes(1);
    expect(result.status).toBe("maintained");
    expect(result.resistance.outcome).toBe("failed");
    expect(result.application?.stage?.failureDegree).toBe(1);
    expect(result.concentration).toMatchObject({
      lastMaintainedTurnKey: "2:hero-1",
      nextMaintenanceTurnKey: "3:hero-1",
    });
    expect(result.action).toMatchObject({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    });
  });

  it("advances a failed maintenance save to the next Affliction degree", () => {
    const initial = createInitialUse();
    const encounter = advanceToNextHeroTurn(initial.encounter);

    const result = executePowerAfflictionConcentrationMaintenance(
      encounter,
      initial.session,
      initial.concentration as PowerConcentrationAffliction,
      () => 9,
    );

    expect(result.status).toBe("maintained");
    expect(result.application?.stage?.failureDegree).toBe(2);
    expect(result.session.participants["villain-1"].conditions).toEqual([
      expect.objectContaining({ stage: 2, conditionId: "atordoado" }),
    ]);
  });

  it("uses the transient target character and consumes one temporary save modifier", () => {
    const initial = executePowerAttackWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      { ...request(), targetCharacter },
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(5),
    );
    const session = applySessionEvent(initial.session, {
      type: "apply-temporary-modifier",
      modifier: {
        id: "save-bonus-1",
        participantId: "villain-1",
        label: "Cobertura parcial",
        value: 1,
        appliesTo: ["salvamento"],
        consumption: "next-applicable-check",
      },
    }).state;
    const encounter = advanceToNextHeroTurn(initial.encounter);

    const result = executePowerAfflictionConcentrationMaintenance(
      encounter,
      session,
      initial.concentration as PowerConcentrationAffliction,
      () => 5,
      targetCharacter,
    );

    expect(result.resistance.check.total).toBe(11);
    expect(result.resistance.request.difficulty).toEqual({
      label: "CD",
      value: 15,
      kind: "cd",
    });
    expect(result.session.participants["villain-1"].temporaryModifiers).toEqual(
      [],
    );
    expect(
      result.events.filter(
        (event) => event.type === "remove-temporary-modifier",
      ),
    ).toHaveLength(1);
  });

  it("keeps Concentration and prior conditions after a resisted new application", () => {
    const initial = createInitialUse();
    const encounter = advanceToNextHeroTurn(initial.encounter);

    const result = executePowerAfflictionConcentrationMaintenance(
      encounter,
      initial.session,
      initial.concentration as PowerConcentrationAffliction,
      () => 15,
    );

    expect(result.status).toBe("maintained");
    expect(result.concentration).not.toBeNull();
    expect(result.application).toBeNull();
    expect(result.session.participants["villain-1"].conditions).toEqual(
      initial.session.participants["villain-1"].conditions,
    );
    expect(
      result.events.some((event) => event.type === "remove-condition"),
    ).toBe(false);
  });

  it("keeps third-degree conditions on a failed maintenance save and does not release concentration automatically", () => {
    const initial = createInitialUse();
    const encounter = advanceToNextHeroTurn(initial.encounter);

    const result = executePowerAfflictionConcentrationMaintenance(
      encounter,
      initial.session,
      initial.concentration as PowerConcentrationAffliction,
      () => 1,
    );

    expect(result.status).toBe("maintained");
    expect(result.concentration).not.toBeNull();
    expect(result.application?.stage?.failureDegree).toBe(3);
    expect(result.session.participants["villain-1"].conditions).toEqual([
      expect.objectContaining({ stage: 3, conditionId: "incapacitado" }),
    ]);
  });

  it("rejects a stale maintenance turn before rolling", () => {
    const initial = createInitialUse();
    const rollD20 = vi.fn(() => 14);

    expect(() =>
      executePowerAfflictionConcentrationMaintenance(
        initial.encounter,
        initial.session,
        initial.concentration as PowerConcentrationAffliction,
        rollD20,
      ),
    ).toThrow(
      "affliction concentration turn key does not match encounter turn",
    );
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects a different scene before rolling", () => {
    const initial = createInitialUse();
    const encounter = advanceToNextHeroTurn(initial.encounter);
    const rollD20 = vi.fn(() => 14);

    expect(() =>
      executePowerAfflictionConcentrationMaintenance(
        { ...encounter, id: "other-encounter" },
        initial.session,
        initial.concentration as PowerConcentrationAffliction,
        rollD20,
      ),
    ).toThrow("affliction concentration requires the same scene");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("makes a fresh resistance check even after the previous condition was recovered", () => {
    const initial = createInitialUse();
    const encounter = advanceToNextHeroTurn(initial.encounter);
    const session = applySessionEvent(initial.session, {
      type: "remove-condition",
      participantId: "villain-1",
      conditionInstanceId: "attack-1:degree-1",
    }).state;
    const rollD20 = vi.fn(() => 14);

    const result = executePowerAfflictionConcentrationMaintenance(
      encounter,
      session,
      initial.concentration as PowerConcentrationAffliction,
      rollD20,
    );
    expect(result.status).toBe("maintained");
    expect(rollD20).toHaveBeenCalledTimes(1);
  });
});
