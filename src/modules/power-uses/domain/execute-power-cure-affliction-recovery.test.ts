import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
  type EncounterState,
} from "../../encounter-state";
import {
  applySessionEvent,
  createSessionState,
  type SessionState,
} from "../../session-state";
import type { Effect, Power } from "../../powers";
import {
  executePowerCureAfflictionRecovery,
  type PowerCureAfflictionRecoveryRequest,
} from "./execute-power-cure";

const healingEffect: Effect = {
  id: "cura",
  name: "Cura",
  baseCost: 2,
  description: "Ajuda a recuperar condições.",
  category: "geral",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const healingPower: Power = {
  id: "power-healing-1",
  name: "Cura Restauradora",
  effects: [healingEffect],
  rank: 7,
  descriptors: ["biológico"],
  modifiers: [],
};

const afflictionEffect: Effect = {
  id: "aflicao",
  name: "Aflição",
  baseCost: 1,
  description: "Impõe condições progressivas.",
  category: "ataque",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const afflictionPower: Power = {
  id: "power-affliction-1",
  name: "Laço incapacitante",
  effects: [afflictionEffect],
  rank: 5,
  descriptors: [],
  modifiers: [],
  effectOptions: {
    aflicao: {
      aflicaoResistencia: "fortitude",
      aflicaoGrau1: "tonto",
      aflicaoGrau2: "atordoado",
      aflicaoGrau3: "incapacitado",
    },
  },
};

const nonHealingPower: Power = {
  ...healingPower,
  id: "power-damage-1",
  effects: [
    {
      ...healingEffect,
      id: "dano",
      name: "Dano",
    },
  ],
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

function sessionWithAfflictionStage(stage: number): SessionState {
  const session = applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: `affliction-${stage}`,
      participantId: "villain-1",
      conditionId: stage === 3 ? "incapacitado" : "atordoado",
      label: stage === 3 ? "Incapacitado" : "Atordoado",
      components: ["condition"],
      source: "power:power-affliction-1:effect:aflicao",
      stage,
    },
  }).state;
  return applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "actor-alert-1",
      participantId: "hero-1",
      conditionId: "alerta",
      label: "Alerta",
      components: ["condition"],
    },
  }).state;
}

function sessionWithNoAffliction(): SessionState {
  const session = applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: "actor-alert-1",
      participantId: "hero-1",
      conditionId: "alerta",
      label: "Alerta",
      components: ["condition"],
    },
  }).state;
  return applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "target-alert-1",
      participantId: "villain-1",
      conditionId: "alerta",
      label: "Alerta",
      components: ["condition"],
    },
  }).state;
}

function request(
  overrides: Partial<PowerCureAfflictionRecoveryRequest> = {},
): PowerCureAfflictionRecoveryRequest {
  return {
    power: healingPower,
    actorId: "hero-1",
    targetId: "villain-1",
    rule: { effectId: "cura", actionType: "standard" },
    modifiers: [],
    afflictionPower,
    afflictionEffectId: "aflicao",
    ...overrides,
  };
}

describe("executePowerCureAfflictionRecovery", () => {
  it("ends a third-degree affliction with Healing against 10 plus its rank", () => {
    const result = executePowerCureAfflictionRecovery(
      createStartedEncounter(),
      sessionWithAfflictionStage(3),
      request(),
      () => 8,
    );

    expect(result.resolution.outcome).toBe("success");
    expect(result.resolution.request.target).toEqual({
      label: "CD de Recuperação de Aflição",
      value: 15,
      kind: "cd",
    });
    expect(result.resolution.request.modifiers).toEqual([
      { label: "Cura", value: 7 },
    ]);
    expect(result.status).toBe("ended");
    expect(result.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    });
    expect(result.session.participants["villain-1"].conditions).toEqual([]);
    expect(result.events).toEqual([
      {
        type: "remove-condition",
        participantId: "villain-1",
        conditionInstanceId: "affliction-3",
      },
    ]);
  });

  it("consumes one action but preserves a third-degree affliction after failure", () => {
    const session = sessionWithAfflictionStage(3);
    const result = executePowerCureAfflictionRecovery(
      createStartedEncounter(),
      session,
      request(),
      () => 1,
    );

    expect(result.resolution.outcome).toBe("failure");
    expect(result.status).toBe("maintained");
    expect(result.session).toBe(session);
    expect(result.events).toEqual([]);
    expect(result.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    });
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
  });

  it("removes only conditions from the referenced affliction source", () => {
    const session = applySessionEvent(sessionWithAfflictionStage(3), {
      type: "apply-condition",
      condition: {
        id: "unrelated-condition-1",
        participantId: "villain-1",
        conditionId: "vulneravel",
        label: "Vulnerável",
        components: ["condition"],
        source: "power:other-affliction:effect:aflicao",
        stage: 3,
      },
    }).state;

    const result = executePowerCureAfflictionRecovery(
      createStartedEncounter(),
      session,
      request(),
      () => 8,
    );

    expect(result.status).toBe("ended");
    expect(result.session.participants["villain-1"].conditions).toEqual([
      expect.objectContaining({ id: "unrelated-condition-1" }),
    ]);
    expect(result.events).toEqual([
      {
        type: "remove-condition",
        participantId: "villain-1",
        conditionInstanceId: "affliction-3",
      },
    ]);
  });

  it.each([1, 2])("rejects a degree %s condition before rolling", (stage) => {
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executePowerCureAfflictionRecovery(
        createStartedEncounter(),
        sessionWithAfflictionStage(stage),
        request(),
        rollD20,
      ),
    ).toThrow("third-degree");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects self-help before rolling", () => {
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executePowerCureAfflictionRecovery(
        createStartedEncounter(),
        sessionWithAfflictionStage(3),
        request({ actorId: "villain-1" }),
        rollD20,
      ),
    ).toThrow("outside help");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects a non-Healing effect before rolling", () => {
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executePowerCureAfflictionRecovery(
        createStartedEncounter(),
        sessionWithAfflictionStage(3),
        request({
          power: nonHealingPower,
          rule: { effectId: "dano", actionType: "standard" },
        }),
        rollD20,
      ),
    ).toThrow("cura effect");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects an affliction without an active third-degree condition", () => {
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executePowerCureAfflictionRecovery(
        createStartedEncounter(),
        sessionWithNoAffliction(),
        request(),
        rollD20,
      ),
    ).toThrow("no active condition");
    expect(rollD20).not.toHaveBeenCalled();
  });
});
