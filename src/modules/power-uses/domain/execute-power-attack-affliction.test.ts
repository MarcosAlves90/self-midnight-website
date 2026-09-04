import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import { createSessionState } from "../../session-state";
import type { Effect, Power } from "../../powers";
import { executePowerAttack } from "./execute-power-attack";
import {
  executePowerAttackWithAffliction,
  resolvePowerAfflictionAfterHit,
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

describe("executePowerAttackWithAffliction", () => {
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
      attack,
      request: use,
      session: createSessionState(),
      save: stagePlan.save,
      stages: stagePlan.stages,
      rollD20: () => 10,
    });

    expect(result.resistance.outcome).toBe("failed");
    expect(result.application.stage?.condition.conditionId).toBe("atordoado");
  });

  it("resolves attack and affliction resistance as one standard action", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(10);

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
});
