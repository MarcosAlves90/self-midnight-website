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
  executePowerCureAfflictionRecoveryRetryAfterMinute,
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
  descriptors: [],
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

function createAfflictedSession(): SessionState {
  let session = applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: "affliction-3",
      participantId: "villain-1",
      conditionId: "incapacitado",
      label: "Incapacitado",
      components: ["condition"],
      source: "power:power-affliction-1:effect:aflicao",
      stage: 3,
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

function failedUse() {
  return executePowerCureAfflictionRecovery(
    createStartedEncounter(),
    createAfflictedSession(),
    request(),
    () => 1,
  );
}

function laterTurn(encounter: EncounterState): EncounterState {
  const next = applyEncounterEvent(encounter, {
    type: "advance-turn",
  }).state;
  return applyEncounterEvent(next, { type: "advance-turn" }).state;
}

describe("executePowerCureAfflictionRecoveryRetryAfterMinute", () => {
  it("retries failed Healing after one minute and ends the same affliction", () => {
    const failed = failedUse();
    const result = executePowerCureAfflictionRecoveryRetryAfterMinute(
      laterTurn(failed.encounter),
      failed.session,
      { failedUse: failed, use: request(), minutesElapsed: 1 },
      () => 8,
    );

    expect(result.use.resolution.outcome).toBe("success");
    expect(result.use.status).toBe("ended");
    expect(result.use.session.participants["villain-1"].conditions).toEqual([]);
    expect(result.session.participants["hero-1"].extraEffort).toEqual({
      usedTurnKey: null,
      pendingFatigue: 0,
    });
  });

  it("preserves the affliction when the timed retry fails", () => {
    const failed = failedUse();
    const result = executePowerCureAfflictionRecoveryRetryAfterMinute(
      laterTurn(failed.encounter),
      failed.session,
      { failedUse: failed, use: request(), minutesElapsed: 1 },
      () => 1,
    );

    expect(result.use.resolution.outcome).toBe("failure");
    expect(result.use.status).toBe("maintained");
    expect(result.use.session).toBe(failed.session);
    expect(result.use.events).toEqual([]);
  });

  it("requires at least one minute before rolling", () => {
    const failed = failedUse();
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executePowerCureAfflictionRecoveryRetryAfterMinute(
        laterTurn(failed.encounter),
        failed.session,
        { failedUse: failed, use: request(), minutesElapsed: 0.5 },
        rollD20,
      ),
    ).toThrow("at least one minute");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("requires the previous specialized Healing attempt to have failed", () => {
    const successful = executePowerCureAfflictionRecovery(
      createStartedEncounter(),
      createAfflictedSession(),
      request(),
      () => 8,
    );
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executePowerCureAfflictionRecoveryRetryAfterMinute(
        laterTurn(successful.encounter),
        successful.session,
        { failedUse: successful, use: request(), minutesElapsed: 1 },
        rollD20,
      ),
    ).toThrow("requires a failed Healing");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("requires the same affliction power and effect", () => {
    const failed = failedUse();
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executePowerCureAfflictionRecoveryRetryAfterMinute(
        laterTurn(failed.encounter),
        failed.session,
        {
          failedUse: failed,
          use: request({
            afflictionPower: { ...afflictionPower, id: "other-affliction" },
          }),
          minutesElapsed: 1,
        },
        rollD20,
      ),
    ).toThrow("requires a failed Healing");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("requires a later encounter turn", () => {
    const failed = failedUse();
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executePowerCureAfflictionRecoveryRetryAfterMinute(
        failed.encounter,
        failed.session,
        { failedUse: failed, use: request(), minutesElapsed: 1 },
        rollD20,
      ),
    ).toThrow("later encounter turn");
    expect(rollD20).not.toHaveBeenCalled();
  });
});
