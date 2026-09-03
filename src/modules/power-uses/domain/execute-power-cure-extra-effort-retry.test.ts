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
  executePowerCureRetry,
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
  actionType: "standard" | "move" | "free" = "standard",
): PowerCureUseRequest {
  return {
    power: curePower,
    actorId: "hero-1",
    targetId: "hero-2",
    rule: { effectId: "cura", actionType },
    modifiers: [],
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

describe("executePowerCureRetry", () => {
  it("spends Extra Effort and retries a failed Cure with another action", () => {
    const failed = failedUse();

    const result = executePowerCureRetry(
      failed.encounter,
      failed.session,
      {
        participantId: "hero-1",
        turnKey: "1:hero-1",
        failedUse: failed,
        use: request("move"),
      },
      () => 20,
    );

    expect(result.authorization).toEqual({
      type: "use-extra-effort",
      participantId: "hero-1",
      turnKey: "1:hero-1",
      benefit: "cure-retry",
    });
    expect(result.use.resolution.outcome).toBe("success");
    expect(result.use.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "move",
    });
    expect(result.session.participants["hero-1"].extraEffort).toEqual({
      usedTurnKey: "1:hero-1",
      pendingFatigue: 1,
    });
    expect(result.session.participants["hero-2"].conditions).toHaveLength(0);
  });

  it("keeps the retry failure in the same state while consuming Extra Effort", () => {
    const failed = failedUse();

    const result = executePowerCureRetry(
      failed.encounter,
      failed.session,
      {
        participantId: "hero-1",
        turnKey: "1:hero-1",
        failedUse: failed,
        use: request("move"),
      },
      () => 1,
    );

    expect(result.use.resolution.outcome).toBe("failure");
    expect(result.use.session.participants["hero-2"].conditions).toHaveLength(
      1,
    );
    expect(
      result.session.participants["hero-1"].extraEffort.pendingFatigue,
    ).toBe(1);
  });

  it("rejects a duplicate retry before rolling or consuming another action", () => {
    const failed = failedUse();
    const firstRetry = executePowerCureRetry(
      failed.encounter,
      failed.session,
      {
        participantId: "hero-1",
        turnKey: "1:hero-1",
        failedUse: failed,
        use: request("move"),
      },
      () => 20,
    );
    const roller = vi.fn(() => 20);
    const before = structuredClone(firstRetry.session);

    expect(() =>
      executePowerCureRetry(
        firstRetry.use.encounter,
        firstRetry.session,
        {
          participantId: "hero-1",
          turnKey: "1:hero-1",
          failedUse: failed,
          use: request("free"),
        },
        roller,
      ),
    ).toThrow("extra effort already used this turn");
    expect(roller).not.toHaveBeenCalled();
    expect(firstRetry.session).toEqual(before);
  });

  it("requires a failed Cure from the same actor and target in the current turn", () => {
    const failed = failedUse();
    const successful = executePowerCure(
      createStartedEncounter(),
      createDamagedSession(),
      request(),
      () => 20,
    );
    const before = structuredClone(failed.session);

    expect(() =>
      executePowerCureRetry(
        failed.encounter,
        failed.session,
        {
          participantId: "hero-1",
          turnKey: "1:hero-1",
          failedUse: successful,
          use: request("move"),
        },
        () => 20,
      ),
    ).toThrow("power cure retry requires a failed Cure");

    expect(failed.session).toEqual(before);
  });

  it("preserves all input states when the retry contract is invalid", () => {
    const failed = failedUse();
    const encounter = structuredClone(failed.encounter);
    const session = structuredClone(failed.session);

    expect(() =>
      executePowerCureRetry(
        failed.encounter,
        failed.session,
        {
          participantId: "hero-1",
          turnKey: "2:hero-1",
          failedUse: failed,
          use: request("move"),
        },
        () => 20,
      ),
    ).toThrow("power cure retry turn key does not match encounter turn");

    expect(failed.encounter).toEqual(encounter);
    expect(failed.session).toEqual(session);
  });

  it("does not expose Extra Effort consumption when the retry action is unavailable", () => {
    const failed = failedUse();
    const before = structuredClone(failed.session);

    expect(() =>
      executePowerCureRetry(
        failed.encounter,
        failed.session,
        {
          participantId: "hero-1",
          turnKey: "1:hero-1",
          failedUse: failed,
          use: request("standard"),
        },
        () => 20,
      ),
    ).toThrow("standard action has no remaining balance");

    expect(failed.session).toEqual(before);
  });
});
