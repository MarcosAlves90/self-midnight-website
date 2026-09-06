import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import { createSessionState, type SessionState } from "../../session-state";
import type { Effect, ModifierInstance, Power } from "../../powers";
import {
  executePowerMultiattackWithAffliction,
  type PowerMultiattackAfflictionRequest,
} from "./execute-power-attack-multiattack-affliction";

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
  name: "Laço mental em leque",
  effects: [effect],
  rank: 5,
  descriptors: [],
  modifiers: [
    {
      id: "multiattack-1",
      modifierId: "multiataque",
      modifier: {
        id: "multiataque",
        name: "Multiataque",
        type: "extra",
        costPerRank: 1,
        description: "Atinge múltiplos alvos.",
      },
    },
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

const secondaryPower: Power = {
  ...power,
  id: "secondary-affliction-multiattack-power",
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

const concentrationAfflictionPower: Power = {
  ...power,
  id: "concentration-affliction-multiattack-power",
  modifiers: [
    ...power.modifiers,
    {
      id: "concentration-affliction-1",
      modifierId: "concentracao-aflicao",
      modifier: {
        id: "concentracao-aflicao",
        name: "Concentração",
        type: "extra",
        costPerRank: 1,
        appliesTo: ["aflicao"],
        description: "Mantém cada Aflição com uma ação padrão.",
      },
    } satisfies ModifierInstance,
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
    participant: { id: "villain-1", label: "Vilão 1", initiative: 5 },
  }).state;
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: { id: "villain-2", label: "Vilão 2", initiative: 4 },
  }).state;
  return applyEncounterEvent(encounter, { type: "start-encounter" }).state;
}

function sessionForTargets(): SessionState {
  const participant = {
    conditions: [],
    damage: 0,
    fatigue: 0,
    heroPoints: 1,
    extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
    temporaryModifiers: [],
  };
  return {
    participants: {
      "villain-1": participant,
      "villain-2": participant,
    },
  };
}

function request(
  overrides: Partial<PowerMultiattackAfflictionRequest> = {},
): PowerMultiattackAfflictionRequest {
  return {
    power,
    actorId: "hero-1",
    rule: { effectId: "aflicao", actionType: "standard" },
    modifiers: [],
    targets: [
      {
        targetId: "villain-1",
        targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
        resistanceModifiers: [],
        conditionInstanceIdPrefix: "multi-1",
      },
      {
        targetId: "villain-2",
        targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
        resistanceModifiers: [],
        conditionInstanceIdPrefix: "multi-2",
      },
    ],
    ...overrides,
  };
}

function powerWithModifier(modifierId: "progressiva" | "concentracao"): Power {
  return {
    ...power,
    modifiers: [
      ...power.modifiers,
      {
        id: `${modifierId}-1`,
        modifierId,
        modifier: {
          id: modifierId,
          name: modifierId,
          type: "extra",
          costPerRank: 1,
          description: "Modificador de teste",
        },
      },
    ],
  };
}

describe("executePowerMultiattackWithAffliction", () => {
  it("resolves one resistance per hit while consuming one standard action", () => {
    const rollD20 = vi
      .fn()
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(10);

    const result = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      request(),
      rollD20,
    );

    expect(rollD20).toHaveBeenCalledTimes(4);
    expect(
      result.attacks.map((target) => target.attack.resolution.outcome),
    ).toEqual(["hit", "hit"]);
    expect(
      result.attacks.map((target) => target.resistance?.request.save),
    ).toEqual(["vontade", "vontade"]);
    expect(result.session.participants["villain-1"].conditions).toEqual([
      expect.objectContaining({ id: "multi-1:degree-2" }),
    ]);
    expect(result.session.participants["villain-2"].conditions).toEqual([
      expect.objectContaining({ id: "multi-2:degree-2" }),
    ]);
    expect(result.action.type).toBe("spend-action");
  });

  it("emits one full-rank Affliction Secondary Effect schedule per hit", () => {
    const result = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      request({ power: secondaryPower }),
      vi
        .fn()
        .mockReturnValueOnce(12)
        .mockReturnValueOnce(12)
        .mockReturnValueOnce(10)
        .mockReturnValueOnce(10),
    );

    expect(
      result.attacks.map((target) => target.secondaryEffect?.save),
    ).toEqual(["vontade", "vontade"]);
    expect(
      result.secondaryAfflictions.map((secondary) => secondary.initialTurnKey),
    ).toEqual(["1:hero-1", "1:hero-1"]);
    expect(
      result.secondaryAfflictions.map(
        (secondary) => secondary.stages[0].condition.id,
      ),
    ).toEqual(["multi-1:degree-1", "multi-2:degree-1"]);
    expect(result.secondaryAfflictions).toHaveLength(2);
    expect(
      result.secondaryEffectSchedules.map((schedule) => schedule.dueTurnKey),
    ).toEqual(["2:hero-1", "2:hero-1"]);
  });

  it("keeps a miss independent from the hit and its resistance", () => {
    const rollD20 = vi
      .fn()
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(10);

    const result = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      request({ power: secondaryPower }),
      rollD20,
    );

    expect(rollD20).toHaveBeenCalledTimes(3);
    expect(result.attacks[0].attack.resolution.outcome).toBe("miss");
    expect(result.attacks[0].resistance).toBeNull();
    expect(result.attacks[1].attack.resolution.outcome).toBe("hit");
    expect(result.attacks[1].resistance?.outcome).toBe("failed");
    expect(result.session.participants["villain-1"].conditions).toEqual([]);
    expect(result.session.participants["villain-2"].conditions).toEqual([
      expect.objectContaining({ id: "multi-2:degree-2" }),
    ]);
    expect(result.attacks[0].secondaryEffect).toBeUndefined();
    expect(result.secondaryAfflictions).toHaveLength(1);
    expect(result.secondaryAfflictions[0].use.targetId).toBe("villain-2");
  });

  it("does not mutate the session input while chaining target events", () => {
    const session = sessionForTargets();
    const result = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      session,
      request(),
      () => 12,
    );

    expect(session).toEqual(sessionForTargets());
    expect(result.session).not.toBe(session);
    expect(result.events.length).toBeGreaterThan(0);
  });

  it("allows the empty base session when every target misses", () => {
    const result = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      request(),
      () => 1,
    );

    expect(result.attacks.every((target) => target.resistance === null)).toBe(
      true,
    );
  });

  it("rejects malformed target data before rolling or consuming an action", () => {
    const rollD20 = vi.fn(() => 12);
    const baseRequest = request();

    expect(() =>
      executePowerMultiattackWithAffliction(
        createStartedEncounter(),
        sessionForTargets(),
        {
          ...baseRequest,
          targets: [
            { ...baseRequest.targets[0], conditionInstanceIdPrefix: "" },
            baseRequest.targets[1],
          ],
        },
        rollD20,
      ),
    ).toThrow(
      "multiattack affliction condition instance id prefix must not be empty",
    );
    expect(rollD20).not.toHaveBeenCalled();

    expect(() =>
      executePowerMultiattackWithAffliction(
        createStartedEncounter(),
        sessionForTargets(),
        {
          ...baseRequest,
          targets: [
            {
              ...baseRequest.targets[0],
              resistanceModifiers: undefined,
            },
            baseRequest.targets[1],
          ],
        } as unknown as PowerMultiattackAfflictionRequest,
        rollD20,
      ),
    ).toThrow("multiattack affliction resistance modifiers must be a list");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects duplicate or insufficient targets before rolling", () => {
    const rollD20 = vi.fn(() => 12);
    const baseRequest = request();

    expect(() =>
      executePowerMultiattackWithAffliction(
        createStartedEncounter(),
        sessionForTargets(),
        {
          ...baseRequest,
          targets: [baseRequest.targets[0], baseRequest.targets[0]],
        },
        rollD20,
      ),
    ).toThrow("multiattack affliction target ids must be unique");
    expect(rollD20).not.toHaveBeenCalled();

    expect(() =>
      executePowerMultiattackWithAffliction(
        createStartedEncounter(),
        sessionForTargets(),
        { ...baseRequest, targets: [baseRequest.targets[0]] },
        rollD20,
      ),
    ).toThrow("multiattack affliction requires at least two targets");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("emits one Progressive Affliction schedule per failed target", () => {
    const result = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      { ...request(), power: powerWithModifier("progressiva") },
      vi
        .fn()
        .mockReturnValueOnce(12)
        .mockReturnValueOnce(12)
        .mockReturnValueOnce(10)
        .mockReturnValueOnce(10),
    );

    expect(result.progressiveAfflictionSchedules).toHaveLength(2);
    expect(
      result.progressiveAfflictionSchedules.map(
        (schedule) => schedule.dueTurnKey,
      ),
    ).toEqual(["2:villain-1", "2:villain-2"]);
    expect(
      result.progressiveAfflictionSchedules.map(
        (schedule) => schedule.request.power.rank,
      ),
    ).toEqual([5, 5]);
    expect(
      result.attacks.map((attack) => attack.progressiveAfflictionSchedule),
    ).toEqual(result.progressiveAfflictionSchedules);
  });

  it("emits one independent Concentration token per failed hit", () => {
    const result = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      { ...request(), power: concentrationAfflictionPower },
      vi
        .fn()
        .mockReturnValueOnce(12)
        .mockReturnValueOnce(12)
        .mockReturnValueOnce(10)
        .mockReturnValueOnce(10),
    );

    expect(result.concentrationAfflictions).toHaveLength(2);
    expect(
      result.attacks.map((target) => target.concentration?.targetId),
    ).toEqual(["villain-1", "villain-2"]);
    expect(
      result.concentrationAfflictions.map(
        (concentration) => concentration.nextMaintenanceTurnKey,
      ),
    ).toEqual(["2:hero-1", "2:hero-1"]);
  });

  it("does not emit Concentration tokens for a miss, resistance or third degree", () => {
    const missOrResisted = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      { ...request(), power: concentrationAfflictionPower },
      vi
        .fn()
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(12)
        .mockReturnValueOnce(20),
    );
    const thirdDegree = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      { ...request(), power: concentrationAfflictionPower },
      vi
        .fn()
        .mockReturnValueOnce(12)
        .mockReturnValueOnce(12)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(1),
    );

    expect(missOrResisted.concentrationAfflictions).toEqual([]);
    expect(thirdDegree.concentrationAfflictions).toEqual([]);
  });

  it("does not schedule a miss or a resisted target", () => {
    const result = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      { ...request(), power: powerWithModifier("progressiva") },
      vi
        .fn()
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(12)
        .mockReturnValueOnce(20),
    );

    expect(result.progressiveAfflictionSchedules).toEqual([]);
    expect(
      result.attacks.map((attack) => attack.progressiveAfflictionSchedule),
    ).toEqual([undefined, undefined]);
  });

  it("continues rejecting Concentration before rolling", () => {
    const rollD20 = vi.fn(() => 12);

    expect(() =>
      executePowerMultiattackWithAffliction(
        createStartedEncounter(),
        sessionForTargets(),
        { ...request(), power: powerWithModifier("concentracao") },
        rollD20,
      ),
    ).toThrow("multiattack affliction does not support concentration");
    expect(rollD20).not.toHaveBeenCalled();
  });
});
