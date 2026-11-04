import { describe, expect, it } from "vitest";

import { resolveAttack } from "../../combat-resolution";
import { createSessionState } from "../../session-state";
import type { ConditionInstance } from "../../session-state";
import type { AttackConsequence } from "./types";
import {
  applyAttackConsequences,
  type AttackConsequencesResult,
} from "./apply-attack-consequences";

const request = {
  attackerId: "hero-1",
  targetId: "villain-1",
  effectId: "strike-1",
  modifiers: [],
  targetDefense: { label: "Esquiva", value: 15, kind: "defesa" as const },
};

function hitResolution() {
  return resolveAttack(request, () => 15);
}

function missResolution() {
  return resolveAttack(request, () => 10);
}

function condition(participantId = "villain-1"): ConditionInstance {
  return {
    id: "condition-1",
    participantId,
    conditionId: "stunned",
    label: "Atordoado",
    components: ["action"],
  };
}

describe("multiple attack consequences", () => {
  it("applies multiple consequences in the declared order", () => {
    const consequences: readonly AttackConsequence[] = [
      { kind: "damage", amount: 2, source: "strike-1" },
      { kind: "condition", condition: condition() },
    ];

    const result = applyAttackConsequences(
      createSessionState(),
      hitResolution(),
      consequences,
    );

    expect(result.events).toEqual([
      {
        type: "record-damage",
        participantId: "villain-1",
        amount: 2,
        source: "strike-1",
      },
      { type: "apply-condition", condition: condition() },
    ]);
    expect(result.state.participants["villain-1"]).toMatchObject({
      damage: 2,
      conditions: [{ conditionId: "stunned" }],
    });
    expect(result.changed).toBe(true);
  });

  it("returns no events for a miss", () => {
    const state = createSessionState();
    const result = applyAttackConsequences(state, missResolution(), [
      { kind: "damage", amount: 2 },
      { kind: "fatigue", amount: 1 },
    ]);

    expect(result).toMatchObject({ state, events: [], changed: false });
  });

  it("rejects an empty list", () => {
    expect(() =>
      applyAttackConsequences(createSessionState(), hitResolution(), []),
    ).toThrow("attack consequences must not be empty");
  });

  it("does not expose a partial state when a later item is invalid", () => {
    const state = createSessionState();

    expect(() =>
      applyAttackConsequences(state, hitResolution(), [
        { kind: "damage", amount: 2 },
        { kind: "fatigue", amount: 0 },
      ]),
    ).toThrow("consequence amount must be a positive integer");
    expect(state).toEqual(createSessionState());
  });

  it("rejects a condition for another participant", () => {
    expect(() =>
      applyAttackConsequences(createSessionState(), hitResolution(), [
        { kind: "condition", condition: condition("other-hero") },
      ]),
    ).toThrow("condition participant must match attack target");
  });

  it("keeps the state and consequence list immutable", () => {
    const state = createSessionState();
    const consequences: AttackConsequence[] = [
      { kind: "damage", amount: 2 },
    ];
    const beforeState = structuredClone(state);
    const beforeConsequences = structuredClone(consequences);

    const result: AttackConsequencesResult = applyAttackConsequences(
      state,
      hitResolution(),
      consequences,
    );

    expect(state).toEqual(beforeState);
    expect(consequences).toEqual(beforeConsequences);
    expect(result.state).not.toBe(state);
  });
});
