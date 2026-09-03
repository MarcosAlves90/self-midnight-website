import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { EncounterState } from "../../encounter-state";
import { createSessionState } from "../../session-state";
import type { SessionState } from "../../session-state";
import type { Effect, Power } from "../../powers";
import { executeExtraEffortPowerSavingThrow } from "./execute-extra-effort-power-saving-throw";
import type { ExtraEffortPowerSavingThrowRequest } from "./types";

const effect: Effect = {
  id: "stun-1",
  name: "Atordoar",
  baseCost: 1,
  description: "Efeito de salvamento",
  category: "controle",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const power: Power = {
  id: "power-1",
  name: "Rajada mental",
  effects: [effect],
  rank: 5,
  descriptors: [],
  modifiers: [],
};

function startedEncounter(): EncounterState {
  let state = createEncounterState("encounter-1");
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

function validSession(): SessionState {
  const session = createSessionState();
  return {
    ...session,
    participants: {
      "hero-1": {
        conditions: [],
        damage: 1,
        fatigue: 0,
        heroPoints: 0,
        extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
        temporaryModifiers: [],
      },
    },
  };
}

const request: ExtraEffortPowerSavingThrowRequest = {
  participantId: "hero-1",
  turnKey: "round-1:hero-1",
  use: {
    power,
    actorId: "hero-1",
    targetId: "villain-1",
    rule: { effectId: "stun-1", actionType: "standard", save: "fortitude" },
    modifiers: [{ label: "Poder", value: 2 }],
  },
};

describe("executeExtraEffortPowerSavingThrow", () => {
  it("raises the power rank and derived saving difficulty", () => {
    const result = executeExtraEffortPowerSavingThrow(
      startedEncounter(),
      validSession(),
      request,
      () => 10,
    );

    expect(result.power.enhancedEffect.rank).toBe(6);
    expect(result.use.execution.request.savingThrow.difficulty).toEqual({
      label: "CD",
      value: 16,
      kind: "cd",
    });
    expect(result.use.execution.encounter.actionsByParticipant["hero-1"]).toEqual(
      { standard: 0, move: 1, free: 1 },
    );
    expect(result.session.participants["hero-1"].extraEffort.pendingFatigue).toBe(
      1,
    );
  });

  it("applies the rank delta to an explicit difficulty", () => {
    const explicitRequest: ExtraEffortPowerSavingThrowRequest = {
      ...request,
      use: {
        ...request.use,
        difficulty: { label: "CD ajustada", value: 20, kind: "cd" },
      },
    };

    const result = executeExtraEffortPowerSavingThrow(
      startedEncounter(),
      validSession(),
      explicitRequest,
      () => 10,
    );

    expect(result.use.execution.request.savingThrow.difficulty).toEqual({
      label: "CD ajustada",
      value: 21,
      kind: "cd",
    });
  });

  it("rejects an actor mismatch before consuming effort or rolling", () => {
    const session = validSession();
    const before = structuredClone(session);
    const roller = vi.fn(() => 10);

    expect(() =>
      executeExtraEffortPowerSavingThrow(
        startedEncounter(),
        session,
        { ...request, participantId: "hero-2" },
        roller,
      ),
    ).toThrow("extra-effort power saving throw participant must match actor");
    expect(roller).not.toHaveBeenCalled();
    expect(session).toEqual(before);
  });

  it("rejects permanent effects before consuming effort", () => {
    const session = validSession();
    const before = structuredClone(session);
    const permanentRequest = {
      ...request,
      use: {
        ...request.use,
        power: { ...power, effects: [{ ...effect, duration: "permanente" }] },
      },
    } as ExtraEffortPowerSavingThrowRequest;

    expect(() =>
      executeExtraEffortPowerSavingThrow(
        startedEncounter(),
        session,
        permanentRequest,
        () => 10,
      ),
    ).toThrow("extra effort power cannot enhance permanent effects");
    expect(session).toEqual(before);
  });

  it("does not expose effort consumption when action execution fails", () => {
    const session = validSession();
    const before = structuredClone(session);
    const exhausted = applyEncounterEvent(
      applyEncounterEvent(startedEncounter(), {
        type: "spend-action",
        participantId: "hero-1",
        actionType: "standard",
      }).state,
      {
        type: "spend-action",
        participantId: "hero-1",
        actionType: "move",
      },
    ).state;

    expect(() =>
      executeExtraEffortPowerSavingThrow(exhausted, session, request, () => 10),
    ).toThrow("standard action has no remaining balance");
    expect(session).toEqual(before);
  });
});
