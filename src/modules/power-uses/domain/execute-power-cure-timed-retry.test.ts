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
import type { Power } from "../../powers";
import {
  executePowerCure,
  executePowerCureRetryAfterMinute,
  type PowerCureUseRequest,
} from "./execute-power-cure";

const curePower: Power = {
  id: "power-cure-1",
  name: "Cura Revigorante",
  effects: [
    {
      id: "cura",
      name: "Cura",
      baseCost: 2,
      description: "Remove condições de Dano.",
      category: "geral",
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
    },
  ],
  rank: 5,
  descriptors: ["biológico"],
  modifiers: [],
};

function createStartedEncounter(): EncounterState {
  let encounter = createEncounterState("encounter-1");
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: { id: "hero-1", label: "Herói", initiative: 10 },
  }).state;
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: { id: "hero-2", label: "Aliado", initiative: 5 },
  }).state;
  return applyEncounterEvent(encounter, { type: "start-encounter" }).state;
}

function createDamagedSession(): SessionState {
  let session = createSessionState();
  session = applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "actor-condition-1",
      participantId: "hero-1",
      conditionId: "alerta",
      label: "Alerta",
      components: ["condition"],
    },
  }).state;
  return applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "target-condition-1",
      participantId: "hero-2",
      conditionId: "tonto",
      label: "Tonto",
      components: ["condition"],
      duration: { kind: "turns", remaining: 1 },
    },
  }).state;
}

function request(
  overrides: Partial<PowerCureUseRequest> = {},
): PowerCureUseRequest {
  return {
    power: curePower,
    actorId: "hero-1",
    targetId: "hero-2",
    rule: { effectId: "cura", actionType: "standard" },
    modifiers: [],
    ...overrides,
  };
}

function failedUse() {
  return executePowerCure(
    createStartedEncounter(),
    createDamagedSession(),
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

describe("executePowerCureRetryAfterMinute", () => {
  it("retries a failed Cure after one minute without Extra Effort", () => {
    const failed = failedUse();
    const result = executePowerCureRetryAfterMinute(
      laterTurn(failed.encounter),
      failed.session,
      {
        failedUse: failed,
        use: request(),
        minutesElapsed: 1,
      },
      () => 20,
    );

    expect(result.use.resolution.outcome).toBe("success");
    expect(result.use.session.participants["hero-2"].conditions).toEqual([]);
    expect(result.use.encounter.actionsByParticipant["hero-1"].standard).toBe(
      0,
    );
    expect(result.session.participants["hero-1"].extraEffort).toEqual({
      usedTurnKey: null,
      pendingFatigue: 0,
    });
  });

  it("preserves the target when the timed retry also fails", () => {
    const failed = failedUse();
    const result = executePowerCureRetryAfterMinute(
      laterTurn(failed.encounter),
      failed.session,
      { failedUse: failed, use: request(), minutesElapsed: 1 },
      () => 1,
    );

    expect(result.use.resolution.outcome).toBe("failure");
    expect(result.use.session).toBe(failed.session);
    expect(result.use.events).toEqual([]);
  });

  it("requires at least one elapsed minute before rolling", () => {
    const failed = failedUse();
    const rollD20 = vi.fn(() => 20);
    const encounter = laterTurn(failed.encounter);
    const session = structuredClone(failed.session);

    expect(() =>
      executePowerCureRetryAfterMinute(
        encounter,
        failed.session,
        { failedUse: failed, use: request(), minutesElapsed: 0.5 },
        rollD20,
      ),
    ).toThrow("at least one minute");
    expect(rollD20).not.toHaveBeenCalled();
    expect(failed.session).toEqual(session);
  });

  it("requires the previous Cure to have failed", () => {
    const encounter = createStartedEncounter();
    const session = createDamagedSession();
    const successful = executePowerCure(
      encounter,
      session,
      request(),
      () => 20,
    );
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executePowerCureRetryAfterMinute(
        laterTurn(successful.encounter),
        successful.session,
        { failedUse: successful, use: request(), minutesElapsed: 1 },
        rollD20,
      ),
    ).toThrow("requires a failed Cure");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("requires the retry to reference the same actor and target", () => {
    const failed = failedUse();
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executePowerCureRetryAfterMinute(
        laterTurn(failed.encounter),
        failed.session,
        {
          failedUse: failed,
          use: request({ actorId: "hero-2" }),
          minutesElapsed: 1,
        },
        rollD20,
      ),
    ).toThrow("requires a failed Cure");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("requires a later encounter turn", () => {
    const failed = failedUse();
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executePowerCureRetryAfterMinute(
        failed.encounter,
        failed.session,
        { failedUse: failed, use: request(), minutesElapsed: 1 },
        rollD20,
      ),
    ).toThrow("later encounter turn");
    expect(rollD20).not.toHaveBeenCalled();
  });
});
