import { describe, expect, it } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { EncounterState } from "../../encounter-state";
import { applySessionEvent, createSessionState } from "../../session-state";
import type { Effect, Power } from "../../powers";
import {
  executePowerSavingThrowWithSession,
  type PowerSavingThrowWithSessionRequest,
} from "./execute-power-saving-throw-with-session";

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

function savingRequest(
  overrides: Partial<PowerSavingThrowWithSessionRequest> = {},
): PowerSavingThrowWithSessionRequest {
  return {
    power,
    actorId: "hero-1",
    targetId: "villain-1",
    rule: {
      effectId: "stun-1",
      actionType: "standard",
      save: "fortitude",
    },
    modifiers: [{ label: "Poder", value: 2 }],
    difficulty: { label: "CD", value: 15, kind: "cd" },
    ...overrides,
  };
}

describe("power saving throw character integration", () => {
  it("forwards session restrictions to the saving throw action engine", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: "dazed-1",
        participantId: "hero-1",
        conditionId: "tonto",
        label: "Tonto",
        components: ["action"],
      },
    }).state;

    expect(() =>
      executePowerSavingThrowWithSession(
        createStartedEncounter(),
        session,
        savingRequest({
          rule: { effectId: "stun-1", actionType: "full", save: "fortitude" },
        }),
        () => 15,
      ),
    ).toThrow("dazed participant cannot take move or full action");
  });

  it("adds the target character save before caller and temporary modifiers", () => {
    let session = createSessionState();
    session = applySessionEvent(session, {
      type: "apply-temporary-modifier",
      modifier: {
        id: "cover-1",
        participantId: "villain-1",
        label: "Cobertura",
        value: 1,
        appliesTo: ["salvamento"],
        consumption: "next-applicable-check",
      },
    }).state;

    const result = executePowerSavingThrowWithSession(
      createStartedEncounter(),
      session,
      savingRequest({ targetCharacter }),
      () => 10,
    );

    expect(result.execution.resolution.request.modifiers).toEqual([
      { label: "Fortitude", value: 7 },
      { label: "Poder", value: 2 },
      { label: "Cobertura", value: 1 },
    ]);
    expect(result.execution.resolution.check.total).toBe(20);
    expect(result.execution.resolution.request.difficulty).toEqual({
      label: "CD",
      value: 15,
      kind: "cd",
    });
    expect(result.request.targetCharacter).toBe(targetCharacter);
    expect(result.session.participants["villain-1"].temporaryModifiers).toEqual(
      [],
    );
  });

  it("projects weakened VIG into the selected power save without changing the request", () => {
    let session = createSessionState();
    session = applySessionEvent(session, {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "weaken-vigor",
        participantId: "villain-1",
        traitId: "VIG",
        points: 2,
        maximum: 5,
      },
    }).state;
    const request = savingRequest({ targetCharacter });
    const beforeRequest = structuredClone(request);
    const beforeCharacter = structuredClone(targetCharacter);

    const result = executePowerSavingThrowWithSession(
      createStartedEncounter(),
      session,
      request,
      () => 10,
    );

    expect(result.execution.resolution.request.modifiers[0]).toEqual({
      label: "Fortitude",
      value: 5,
    });
    expect(request).toEqual(beforeRequest);
    expect(targetCharacter).toEqual(beforeCharacter);
  });

  it("preserves legacy modifiers when no target character is supplied", () => {
    const result = executePowerSavingThrowWithSession(
      createStartedEncounter(),
      createSessionState(),
      savingRequest(),
      () => 10,
    );

    expect(result.execution.resolution.request.modifiers).toEqual([
      { label: "Poder", value: 2 },
    ]);
    expect(result.execution.resolution.check.total).toBe(12);
  });
});
