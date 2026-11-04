import { describe, expect, it } from "vitest";

import { resolveSavingThrow } from "../../combat-resolution";
import { createSessionState } from "../../session-state";
import type { ConditionInstance } from "../../session-state";
import { applySavingThrowConsequences } from "./apply-saving-throw-consequences";
import type { SavingThrowConsequence } from "./types";

const resolution = resolveSavingThrow(
  {
    attackerId: "villain-1",
    targetId: "hero-1",
    effectId: "power-1",
    save: "fortitude",
    modifiers: [],
    difficulty: { label: "CD", value: 15, kind: "cd" },
  },
  () => 10,
);

const resistedResolution = resolveSavingThrow(
  resolution.request,
  () => 15,
);

const condition: ConditionInstance = {
  id: "condition-1",
  participantId: "hero-1",
  conditionId: "stunned",
  label: "Atordoado",
  components: ["action"],
};

describe("multiple saving throw consequences", () => {
  it("applies damage and condition in the declared order", () => {
    const consequences: readonly SavingThrowConsequence[] = [
      { kind: "damage", amount: 2, source: "power-1" },
      { kind: "condition", condition },
    ];

    const result = applySavingThrowConsequences(
      createSessionState(),
      resolution,
      consequences,
    );

    expect(result.events).toEqual([
      {
        type: "record-damage",
        participantId: "hero-1",
        amount: 2,
        source: "power-1",
      },
      { type: "apply-condition", condition },
    ]);
    expect(result.state.participants["hero-1"].damage).toBe(2);
    expect(result.state.participants["hero-1"].conditions).toEqual([condition]);
    expect(result.changed).toBe(true);
  });

  it("returns no events when the target resists", () => {
    const state = createSessionState();
    const result = applySavingThrowConsequences(
      state,
      resistedResolution,
      [{ kind: "damage", amount: 2 }],
    );

    expect(result).toMatchObject({
      state,
      events: [],
      changed: false,
    });
  });

  it("rejects an empty consequence list", () => {
    expect(() =>
      applySavingThrowConsequences(createSessionState(), resolution, []),
    ).toThrow("saving throw consequences must not be empty");
  });

  it("does not expose a partially applied state when a later item is invalid", () => {
    const state = createSessionState();

    expect(() =>
      applySavingThrowConsequences(state, resolution, [
        { kind: "damage", amount: 2 },
        { kind: "fatigue", amount: 0 },
      ]),
    ).toThrow("consequence amount must be a positive integer");
    expect(state).toEqual(createSessionState());
  });

  it("does not mutate the input state, list or condition", () => {
    const state = createSessionState();
    const consequences: SavingThrowConsequence[] = [
      { kind: "condition", condition },
    ];
    const beforeState = structuredClone(state);
    const beforeConsequences = structuredClone(consequences);

    const result = applySavingThrowConsequences(
      state,
      resolution,
      consequences,
    );

    expect(state).toEqual(beforeState);
    expect(consequences).toEqual(beforeConsequences);
    expect(result.state).not.toBe(state);
    expect(result.state.participants["hero-1"].conditions[0]).not.toBe(condition);
  });
});
