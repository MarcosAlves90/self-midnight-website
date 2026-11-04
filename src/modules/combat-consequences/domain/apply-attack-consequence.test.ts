import { describe, expect, it } from "vitest";

import { resolveAttack } from "../../combat-resolution";
import { createSessionState } from "../../session-state";
import type { ConditionInstance } from "../../session-state";
import type { AttackConsequence } from "./types";
import {
  applyAttackConsequence,
  type AttackConsequenceResult,
} from "./apply-attack-consequence";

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

describe("attack consequence", () => {
  it("applies damage on a hit", () => {
    const result = applyAttackConsequence(
      createSessionState(),
      hitResolution(),
      { kind: "damage", amount: 3, source: "strike-1" },
    );

    expect(result).toMatchObject({
      event: {
        type: "record-damage",
        participantId: "villain-1",
        amount: 3,
        source: "strike-1",
      },
      changed: true,
    });
    expect(result.state.participants["villain-1"].damage).toBe(3);
  });

  it.each([
    ["fatigue", { kind: "fatigue", amount: 2 }],
    ["condition", { kind: "condition", condition: condition() }],
  ] as const)("applies %s on a hit", (_label, consequence) => {
    const result: AttackConsequenceResult = applyAttackConsequence(
      createSessionState(),
      hitResolution(),
      consequence,
    );

    expect(result.event).not.toBeNull();
    expect(result.changed).toBe(true);
  });

  it("does not apply a consequence on a miss", () => {
    const state = createSessionState();
    const result = applyAttackConsequence(
      state,
      missResolution(),
      { kind: "damage", amount: 3 },
    );

    expect(result).toMatchObject({ state, event: null, changed: false });
  });

  it("still validates a consequence on a miss", () => {
    expect(() =>
      applyAttackConsequence(createSessionState(), missResolution(), {
        kind: "damage",
        amount: 0,
      }),
    ).toThrow("consequence amount must be a positive integer");
  });

  it("rejects a condition that targets another participant", () => {
    expect(() =>
      applyAttackConsequence(createSessionState(), hitResolution(), {
        kind: "condition",
        condition: condition("other-hero"),
      }),
    ).toThrow("condition participant must match attack target");
  });

  it("rejects an invalid attack resolution", () => {
    const invalidResolution = {
      ...hitResolution(),
      outcome: "blocked",
    } as never;

    expect(() =>
      applyAttackConsequence(
        createSessionState(),
        invalidResolution,
        { kind: "damage", amount: 1 },
      ),
    ).toThrow("attack outcome is invalid");
  });

  it("does not mutate state or consequence", () => {
    const state = createSessionState();
    const consequence: AttackConsequence = {
      kind: "condition",
      condition: condition(),
    };
    const beforeState = structuredClone(state);
    const beforeConsequence = structuredClone(consequence);

    applyAttackConsequence(state, hitResolution(), consequence);

    expect(state).toEqual(beforeState);
    expect(consequence).toEqual(beforeConsequence);
  });
});
