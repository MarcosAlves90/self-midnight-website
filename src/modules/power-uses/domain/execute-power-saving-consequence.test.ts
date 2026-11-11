import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { EncounterState } from "../../encounter-state";
import type { SavingThrowConsequence } from "../../combat-consequences";
import { createSessionState } from "../../session-state";
import type { Effect, Power } from "../../powers";
import type { PowerSavingThrowUseRequest } from "./execute-power-saving-throw";
import {
  executePowerSavingThrowWithConsequence,
  executePowerSavingThrowWithConsequences,
  type PowerSavingThrowWithConsequenceRequest,
  type PowerSavingThrowWithConsequencesRequest,
} from "./execute-power-saving-consequence";

const effect: Effect = {
  id: "stun-1",
  name: "Atordoar",
  baseCost: 1,
  description: "Um efeito de salvamento",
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
  descriptors: ["mental"],
  modifiers: [],
};

function createStartedEncounter(): EncounterState {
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

function createUseRequest(): PowerSavingThrowUseRequest {
  return {
    power,
    actorId: "hero-1",
    targetId: "villain-1",
    rule: {
      effectId: "stun-1",
      actionType: "standard",
      save: "fortitude",
    },
    modifiers: [],
    difficulty: { label: "CD", value: 15, kind: "cd" },
  };
}

function consequenceRequest(
  consequence: PowerSavingThrowWithConsequenceRequest["consequence"],
): PowerSavingThrowWithConsequenceRequest {
  return { use: createUseRequest(), consequence };
}

function consequencesRequest(
  consequences: readonly SavingThrowConsequence[],
): PowerSavingThrowWithConsequencesRequest {
  return { use: createUseRequest(), consequences };
}

function condition() {
  return {
    id: "condition-1",
    participantId: "villain-1",
    conditionId: "stunned",
    label: "Atordoado",
    components: ["action"],
  };
}

describe("power saving throw consequences", () => {
  it("updates encounter and session for a failed save with damage", () => {
    const result = executePowerSavingThrowWithConsequence(
      createStartedEncounter(),
      createSessionState(),
      consequenceRequest({ kind: "damage", amount: 3, source: "stun-1" }),
      () => 10,
    );

    expect(
      result.use.execution.encounter.actionsByParticipant["hero-1"].standard,
    ).toBe(0);
    expect(result.consequence).toMatchObject({
      event: {
        type: "record-damage",
        participantId: "villain-1",
        amount: 3,
        source: "stun-1",
      },
      changed: true,
    });
    expect(result.consequence.state.participants["villain-1"].damage).toBe(3);
  });

  it("updates session with a condition for a failed save", () => {
    const result = executePowerSavingThrowWithConsequence(
      createStartedEncounter(),
      createSessionState(),
      consequenceRequest({ kind: "condition", condition: condition() }),
      () => 10,
    );

    expect(
      result.consequence.state.participants["villain-1"].conditions,
    ).toEqual([condition()]);
  });

  it("keeps the session unchanged when the target resists", () => {
    const session = createSessionState();
    const result = executePowerSavingThrowWithConsequence(
      createStartedEncounter(),
      session,
      consequenceRequest({ kind: "damage", amount: 3 }),
      () => 15,
    );

    expect(
      result.use.execution.encounter.actionsByParticipant["hero-1"].standard,
    ).toBe(0);
    expect(result.consequence).toMatchObject({
      state: session,
      event: null,
      changed: false,
    });
  });

  it("does not expose a partial transition when the consequence is invalid", () => {
    const encounter = createStartedEncounter();
    const session = createSessionState();
    const beforeEncounter = structuredClone(encounter);
    const beforeSession = structuredClone(session);
    const rollD20 = vi.fn(() => 10);

    expect(() =>
      executePowerSavingThrowWithConsequence(
        encounter,
        session,
        consequenceRequest({ kind: "damage", amount: 0 }),
        rollD20,
      ),
    ).toThrow("consequence amount must be a positive integer");
    expect(rollD20).toHaveBeenCalledTimes(1);
    expect(encounter).toEqual(beforeEncounter);
    expect(session).toEqual(beforeSession);
  });

  it("keeps the input session and power use immutable", () => {
    const encounter = createStartedEncounter();
    const session = createSessionState();
    const request = consequenceRequest({ kind: "damage", amount: 2 });
    const beforeEncounter = structuredClone(encounter);
    const beforeSession = structuredClone(session);
    const beforeRequest = structuredClone(request);

    executePowerSavingThrowWithConsequence(
      encounter,
      session,
      request,
      () => 10,
    );

    expect(encounter).toEqual(beforeEncounter);
    expect(session).toEqual(beforeSession);
    expect(request).toEqual(beforeRequest);
  });

  it("applies multiple consequences in order with one roll and one action", () => {
    const rollD20 = vi.fn(() => 10);
    const result = executePowerSavingThrowWithConsequences(
      createStartedEncounter(),
      createSessionState(),
      consequencesRequest([
        { kind: "damage", amount: 2, source: "stun-1" },
        { kind: "condition", condition: condition() },
      ]),
      rollD20,
    );

    expect(rollD20).toHaveBeenCalledTimes(1);
    expect(
      result.use.execution.encounter.actionsByParticipant["hero-1"].standard,
    ).toBe(0);
    expect(result.consequences.events.map((event) => event.type)).toEqual([
      "record-damage",
      "apply-condition",
    ]);
    expect(result.consequences.state.participants["villain-1"]).toMatchObject({
      damage: 2,
      conditions: [{ conditionId: "stunned" }],
    });
  });

  it("keeps the session unchanged when the target resists", () => {
    const session = createSessionState();
    const result = executePowerSavingThrowWithConsequences(
      createStartedEncounter(),
      session,
      consequencesRequest([
        { kind: "damage", amount: 2 },
        { kind: "fatigue", amount: 1 },
      ]),
      () => 15,
    );

    expect(result.consequences).toMatchObject({
      state: session,
      events: [],
      changed: false,
    });
  });

  it("rejects an empty consequence list before consuming the action", () => {
    const rollD20 = vi.fn(() => 10);

    expect(() =>
      executePowerSavingThrowWithConsequences(
        createStartedEncounter(),
        createSessionState(),
        consequencesRequest([]),
        rollD20,
      ),
    ).toThrow("saving throw consequences must not be empty");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("does not expose a partial transition when a later consequence is invalid", () => {
    const encounter = createStartedEncounter();
    const session = createSessionState();
    const beforeEncounter = structuredClone(encounter);
    const beforeSession = structuredClone(session);
    const rollD20 = vi.fn(() => 10);

    expect(() =>
      executePowerSavingThrowWithConsequences(
        encounter,
        session,
        consequencesRequest([
          { kind: "damage", amount: 2 },
          { kind: "fatigue", amount: 0 },
        ]),
        rollD20,
      ),
    ).toThrow("consequence amount must be a positive integer");
    expect(rollD20).toHaveBeenCalledTimes(1);
    expect(encounter).toEqual(beforeEncounter);
    expect(session).toEqual(beforeSession);
  });

  it("keeps the plural request immutable", () => {
    const encounter = createStartedEncounter();
    const session = createSessionState();
    const request = consequencesRequest([{ kind: "damage", amount: 2 }]);
    const beforeRequest = structuredClone(request);

    executePowerSavingThrowWithConsequences(
      encounter,
      session,
      request,
      () => 10,
    );

    expect(request).toEqual(beforeRequest);
  });
});
