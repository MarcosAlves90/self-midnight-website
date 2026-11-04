import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { EncounterState } from "../../encounter-state";
import {
  applySessionEvent,
  createSessionState,
  type AbilityId,
  type SessionState,
} from "../../session-state";
import type { Effect, Power } from "../../powers";
import {
  executePowerSavingThrowWithSession,
  executePowerSavingThrowWithSessionOutcome,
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

function sessionWithAbsentAbilities(
  absentAbilities: readonly AbilityId[],
): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "villain-1",
    kind: "character",
    absentAbilities,
  }).state;
}

describe("power saving throw character integration", () => {
  it("returns automatic failure without rolling and still consumes action and temporary modifiers", () => {
    let session = sessionWithAbsentAbilities(["VIG"]);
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
    const roller = vi.fn(() => 20);

    const result = executePowerSavingThrowWithSessionOutcome(
      createStartedEncounter(),
      session,
      savingRequest({ targetCharacter }),
      roller,
    );

    expect(result.kind).toBe("automatic-failure");
    if (result.kind === "automatic-failure") {
      expect(result.absentAbilities).toEqual(["VIG"]);
      expect(result.savingThrow.modifiers).toEqual([
        { label: "Fortitude", value: 0 },
        { label: "Poder", value: 2 },
        { label: "Cobertura", value: 1 },
      ]);
      expect(result).not.toHaveProperty("resolution");
      expect(result.encounter.actionsByParticipant["hero-1"]).toEqual({
        standard: 0,
        move: 1,
        free: 1,
      });
      expect(
        result.session.participants["villain-1"].temporaryModifiers,
      ).toEqual([]);
    }
    expect(roller).not.toHaveBeenCalled();
  });

  it("keeps Resistance eligible when Vigor is absent", () => {
    const roller = vi.fn(() => 20);

    const result = executePowerSavingThrowWithSessionOutcome(
      createStartedEncounter(),
      sessionWithAbsentAbilities(["VIG"]),
      savingRequest({
        targetCharacter,
        rule: {
          effectId: "stun-1",
          actionType: "standard",
          save: "resistencia",
        },
      }),
      roller,
    );

    expect(result.kind).toBe("resolved");
    if (result.kind === "resolved") {
      expect(result.use.execution.resolution.outcome).toBe("resisted");
      expect(result.use.execution.resolution.check.request.d20).toBe(20);
    }
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("delegates an eligible character save to the legacy executor exactly once", () => {
    const roller = vi.fn(() => 10);

    const result = executePowerSavingThrowWithSessionOutcome(
      createStartedEncounter(),
      sessionWithAbsentAbilities([]),
      savingRequest({ targetCharacter }),
      roller,
    );

    expect(result.kind).toBe("resolved");
    if (result.kind === "resolved") {
      expect(result.use.execution.resolution.request.save).toBe("fortitude");
    }
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("preserves the legacy executor when no target character is supplied", () => {
    const roller = vi.fn(() => 10);

    const result = executePowerSavingThrowWithSessionOutcome(
      createStartedEncounter(),
      createSessionState(),
      savingRequest(),
      roller,
    );

    expect(result.kind).toBe("resolved");
    if (result.kind === "resolved") {
      expect(result.use.execution.resolution.request.modifiers).toEqual([
        { label: "Poder", value: 2 },
      ]);
    }
    expect(roller).toHaveBeenCalledTimes(1);
  });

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
      value: 6,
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
