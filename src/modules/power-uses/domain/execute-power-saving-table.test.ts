import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { EncounterState } from "../../encounter-state";
import { createSessionState } from "../../session-state";
import type { ConditionInstance } from "../../session-state";
import type { Effect, Power } from "../../powers";
import type { SavingThrowConsequenceRule } from "../../combat-consequences";
import {
  executePowerSavingThrowWithConsequenceTable,
  type PowerSavingThrowWithConsequenceTableRequest,
} from "./execute-power-saving-table";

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

function createUseRequest(): PowerSavingThrowWithConsequenceTableRequest["use"] {
  return {
    power,
    actorId: "hero-1",
    targetId: "villain-1",
    rule: { effectId: "stun-1", actionType: "standard", save: "fortitude" },
    modifiers: [],
    difficulty: { label: "CD", value: 15, kind: "cd" },
  };
}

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

function condition(): ConditionInstance {
  return {
    id: "condition-1",
    participantId: "villain-1",
    conditionId: "stunned",
    label: "Atordoado",
    components: ["action"],
  };
}

function rules(): readonly SavingThrowConsequenceRule[] {
  return [
    { failureDegree: 1, consequences: [{ kind: "damage", amount: 1 }] },
    {
      failureDegree: 2,
      consequences: [
        { kind: "damage", amount: 2 },
        { kind: "condition", condition: condition() },
      ],
    },
  ];
}

describe("power saving throw consequence table", () => {
  it("selects and applies the table entry in declared order", () => {
    const rollD20 = vi.fn(() => 5);
    const result = executePowerSavingThrowWithConsequenceTable(
      createStartedEncounter(),
      createSessionState(),
      { use: createUseRequest(), rules: rules() },
      rollD20,
    );

    expect(rollD20).toHaveBeenCalledTimes(1);
    expect(result.selection.rule?.failureDegree).toBe(2);
    expect(result.application?.events.map((event) => event.type)).toEqual([
      "record-damage",
      "apply-condition",
    ]);
    expect(result.application?.state.participants["villain-1"].damage).toBe(2);
  });

  it("does not apply a consequence when the target resists", () => {
    const session = createSessionState();
    const result = executePowerSavingThrowWithConsequenceTable(
      createStartedEncounter(),
      session,
      { use: createUseRequest(), rules: rules() },
      () => 15,
    );

    expect(result.selection.rule).toBeNull();
    expect(result.application).toBeNull();
    expect(result.use.execution.resolution.outcome).toBe("resisted");
  });

  it("does not apply a consequence when no threshold is reached", () => {
    const result = executePowerSavingThrowWithConsequenceTable(
      createStartedEncounter(),
      createSessionState(),
      { use: createUseRequest(), rules: rules().slice(1) },
      () => 14,
    );

    expect(result.selection).toMatchObject({ rule: null, consequences: [] });
    expect(result.application).toBeNull();
  });

  it("rejects an invalid table before rolling", () => {
    const rollD20 = vi.fn(() => 5);
    const invalidRules = [rules()[0], rules()[0]];

    expect(() =>
      executePowerSavingThrowWithConsequenceTable(
        createStartedEncounter(),
        createSessionState(),
        { use: createUseRequest(), rules: invalidRules },
        rollD20,
      ),
    ).toThrow("saving throw consequence failure degrees must be unique");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("does not expose a partial transition for an invalid later consequence", () => {
    const session = createSessionState();
    const rollD20 = vi.fn(() => 10);

    expect(() =>
      executePowerSavingThrowWithConsequenceTable(
        createStartedEncounter(),
        session,
        {
          use: createUseRequest(),
          rules: [
            {
              failureDegree: 1,
              consequences: [
                { kind: "damage", amount: 2 },
                { kind: "fatigue", amount: 0 },
              ],
            },
          ],
        },
        rollD20,
      ),
    ).toThrow("consequence amount must be a positive integer");
    expect(rollD20).toHaveBeenCalledTimes(1);
    expect(session).toEqual(createSessionState());
  });

  it("keeps the request and session inputs immutable", () => {
    const session = createSessionState();
    const request = { use: createUseRequest(), rules: rules() };
    const beforeSession = structuredClone(session);
    const beforeRequest = structuredClone(request);

    executePowerSavingThrowWithConsequenceTable(
      createStartedEncounter(),
      session,
      request,
      () => 5,
    );

    expect(session).toEqual(beforeSession);
    expect(request).toEqual(beforeRequest);
  });
});
