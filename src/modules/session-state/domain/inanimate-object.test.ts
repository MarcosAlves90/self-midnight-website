import { describe, expect, it } from "vitest";

import {
  applySessionEvent,
  createSessionState,
  getInanimateObjectDamageStatus,
  getInanimateObjectToughness,
  getNaturalDamageRecoveryStep,
  validateInanimateObjectProfile,
} from "./session-state";
import type {
  ConditionInstance,
  InanimateObjectProfile,
  SessionEvent,
  SessionState,
  TemporaryModifier,
} from "./types";

const stoneProfile: InanimateObjectProfile = {
  material: "stone",
  baseToughness: 5,
  thicknessRankAdjustment: 3,
};

const technologyRepair = {
  type: "repair-object",
  participantId: "object-1",
  check: { skillId: "TECNOLOGIA", outcome: "success" },
  source: "technology-check",
} as const;

function apply(state: SessionState, event: SessionEvent): SessionState {
  return applySessionEvent(state, event).state;
}

function registerObject(state = createSessionState()): SessionState {
  return apply(state, {
    type: "register-participant",
    participantId: "object-1",
    kind: "object",
    objectProfile: stoneProfile,
  });
}

function condition(
  conditionId: string,
  id: string,
  participantId = "object-1",
): ConditionInstance {
  return {
    id,
    participantId,
    conditionId,
    label: conditionId,
    components: ["condition"],
    source: "unrelated-effect",
  };
}

function modifier(id: string, participantId = "object-1"): TemporaryModifier {
  return {
    id,
    participantId,
    label: "Modificador não relacionado",
    value: 2,
    source: "unrelated-effect",
  };
}

describe("inanimate object lifecycle", () => {
  it("validates canonical material Toughness and thickness adjustment", () => {
    expect(getInanimateObjectToughness(stoneProfile)).toBe(8);
    expect(() =>
      validateInanimateObjectProfile({
        material: "stone",
        baseToughness: 4,
        thicknessRankAdjustment: 0,
      }),
    ).toThrow(/Toughness/i);
    expect(() =>
      validateInanimateObjectProfile({
        material: "super-alloy",
        baseToughness: 19,
        thicknessRankAdjustment: 0,
      }),
    ).toThrow(/20/i);
    expect(
      getInanimateObjectToughness({
        material: "super-alloy",
        baseToughness: 20,
        thicknessRankAdjustment: -1,
      }),
    ).toBe(19);
  });

  it("registers an object profile and keeps repeated registration immutable", () => {
    const first = registerObject();
    const repeated = applySessionEvent(first, {
      type: "register-participant",
      participantId: "object-1",
      kind: "object",
      objectProfile: stoneProfile,
    });

    expect(first.participants["object-1"]).toMatchObject({
      kind: "object",
      objectProfile: stoneProfile,
      objectDamageState: { structuralState: "intact" },
    });
    expect(repeated).toEqual({ state: first, changed: false });
    expect(() =>
      applySessionEvent(first, {
        type: "register-participant",
        participantId: "object-1",
        kind: "object",
        objectProfile: { ...stoneProfile, baseToughness: 6 },
      }),
    ).toThrow(/profile cannot change/i);
  });

  it("applies normal damage degrees and keeps inanimate status non-structural", () => {
    const result = applySessionEvent(registerObject(), {
      type: "adjudicate-object-damage",
      participantId: "object-1",
      intent: "damage",
      failureDegrees: 2,
      source: "toughness-check",
    });
    const participant = result.state.participants["object-1"];

    expect(result.changed).toBe(true);
    expect(participant.objectDamageState).toEqual({
      structuralState: "intact",
    });
    expect(participant.conditions).toEqual([
      expect.objectContaining({
        conditionId: "tonto",
        source: "damage-resistance",
      }),
    ]);
    expect(participant.temporaryModifiers).toEqual([
      expect.objectContaining({
        value: -1,
        source: "damage-resistance",
      }),
    ]);
    expect(getInanimateObjectDamageStatus(participant)).toBe("damaged");
  });

  it.each([
    [2, "broken"],
    [3, "destroyed"],
    [4, "destroyed"],
  ] as const)(
    "maps %s structural failure degrees to %s",
    (failureDegrees, structuralState) => {
      const result = applySessionEvent(registerObject(), {
        type: "adjudicate-object-damage",
        participantId: "object-1",
        intent: "bend-break-destroy",
        failureDegrees,
        source: "toughness-check",
      });

      expect(result.state.participants["object-1"].objectDamageState).toEqual({
        structuralState,
      });
      expect(
        getInanimateObjectDamageStatus(result.state.participants["object-1"]),
      ).toBe(structuralState);
    },
  );

  it("advances a broken object to destroyed and repairs only object damage", () => {
    let state = registerObject();
    state = apply(state, {
      type: "apply-condition",
      condition: condition("restrained", "unrelated-condition"),
    });
    state = apply(state, {
      type: "apply-temporary-modifier",
      modifier: modifier("unrelated-modifier"),
    });
    state = apply(state, {
      type: "record-damage",
      participantId: "object-1",
      amount: 7,
    });
    state = apply(state, {
      type: "adjudicate-object-damage",
      participantId: "object-1",
      intent: "damage",
      failureDegrees: 1,
      source: "toughness-check",
    });
    state = apply(state, {
      type: "adjudicate-object-damage",
      participantId: "object-1",
      intent: "bend-break-destroy",
      failureDegrees: 2,
      source: "toughness-check",
    });
    const broken = state;
    state = apply(state, {
      type: "adjudicate-object-damage",
      participantId: "object-1",
      intent: "bend-break-destroy",
      failureDegrees: 3,
      source: "toughness-check",
    });
    expect(state.participants["object-1"].objectDamageState).toEqual({
      structuralState: "destroyed",
    });

    const repaired = apply(state, technologyRepair);
    const participant = repaired.participants["object-1"];
    expect(participant.objectDamageState).toEqual({
      structuralState: "intact",
    });
    expect(participant.conditions).toEqual([
      expect.objectContaining({ id: "unrelated-condition" }),
    ]);
    expect(participant.temporaryModifiers).toEqual([
      expect.objectContaining({ id: "unrelated-modifier" }),
    ]);
    expect(participant.damage).toBe(7);
    expect(participant.objectProfile).toEqual(stoneProfile);
    expect(broken.participants["object-1"].objectDamageState).toEqual({
      structuralState: "broken",
    });
  });

  it("rejects invalid object damage and repair targets without mutation", () => {
    const object = registerObject();
    expect(() =>
      applySessionEvent(object, {
        type: "adjudicate-object-damage",
        participantId: "object-1",
        intent: "damage",
        failureDegrees: 5,
        source: "toughness-check",
      }),
    ).toThrow(/failure degrees/i);
    expect(() =>
      applySessionEvent(object, {
        type: "repair-object",
        participantId: "object-1",
        check: { skillId: "TECNOLOGIA", outcome: "failure" },
        source: "technology-check",
      } as unknown as SessionEvent),
    ).toThrow(/successful Technology/i);
    expect(() => applySessionEvent(object, technologyRepair)).toThrow(
      /does not need repair/i,
    );
    const character = apply(object, {
      type: "register-participant",
      participantId: "character-1",
      kind: "character",
    });
    expect(() =>
      applySessionEvent(character, {
        type: "adjudicate-object-damage",
        participantId: "character-1",
        intent: "damage",
        failureDegrees: 1,
        source: "toughness-check",
      }),
    ).toThrow(/inanimate object/i);
    expect(getNaturalDamageRecoveryStep(object, "object-1")).toEqual({
      kind: "ineligible",
      reason: "object",
    });
  });
});
