import { describe, expect, it } from "vitest";

import { resolveSavingThrow } from "../../combat-resolution";
import { applySavingThrowConsequence } from "./apply-saving-throw-consequence";
import type { SavingThrowConsequence } from "./types";
import type { ConditionInstance } from "../../session-state";
import { createSessionState } from "../../session-state";

const request = {
  attackerId: "villain-1",
  targetId: "hero-1",
  effectId: "stun-1",
  save: "fortitude" as const,
  modifiers: [],
  difficulty: { label: "CD", value: 15, kind: "cd" as const },
};

function resolveSavingThrowFor(d20: number) {
  return resolveSavingThrow(request, () => d20);
}

const condition: ConditionInstance = {
  id: "condition-1",
  participantId: "hero-1",
  conditionId: "stunned",
  label: "Atordoado",
  components: ["action", "defense"],
  source: "stun-1",
  duration: { kind: "rounds", remaining: 1 },
};

describe("saving throw consequences", () => {
  it("does not apply a consequence when the target resists", () => {
    const state = createSessionState();
    const resolution = resolveSavingThrowFor(15);
    const consequence: SavingThrowConsequence = { kind: "damage", amount: 3 };

    const result = applySavingThrowConsequence(state, resolution, consequence);

    expect(result).toMatchObject({
      resolution,
      consequence,
      state,
      changed: false,
      event: null,
    });
  });

  it.each([
    [
      { kind: "damage", amount: 3, source: "stun-1" },
      {
        type: "record-damage",
        participantId: "hero-1",
        amount: 3,
        source: "stun-1",
      },
      "damage",
    ],
    [
      { kind: "fatigue", amount: 1 },
      { type: "record-fatigue", participantId: "hero-1", amount: 1 },
      "fatigue",
    ],
  ] as const)(
    "applies failed saving throw %s through session events",
    (consequence, event, track) => {
      const state = createSessionState();
      const result = applySavingThrowConsequence(
        state,
        resolveSavingThrowFor(10),
        consequence,
      );

      expect(result).toMatchObject({ consequence, event, changed: true });
      expect(result.state.participants["hero-1"][track]).toBe(
        consequence.amount,
      );
    },
  );

  it("applies a failed saving throw condition to the requested target", () => {
    const result = applySavingThrowConsequence(
      createSessionState(),
      resolveSavingThrowFor(10),
      { kind: "condition", condition },
    );

    expect(result).toMatchObject({
      event: { type: "apply-condition", condition },
      changed: true,
    });
    expect(result.state.participants["hero-1"].conditions).toEqual([condition]);
  });

  it("rejects a condition assigned to another participant before changing state", () => {
    const state = createSessionState();
    const otherTarget = { ...condition, participantId: "other-hero" };

    expect(() =>
      applySavingThrowConsequence(state, resolveSavingThrowFor(10), {
        kind: "condition",
        condition: otherTarget,
      }),
    ).toThrow("condition participant must match saving throw target");
    expect(state).toEqual(createSessionState());
  });

  it("rejects required condition fields inherited from a prototype", () => {
    const inheritedCondition = Object.assign(
      Object.create({
        id: "condition-inherited",
        conditionId: "stunned",
        label: "Atordoado",
        components: ["action"],
      }),
      { participantId: "hero-1" },
    ) as ConditionInstance;

    expect(() =>
      applySavingThrowConsequence(
        createSessionState(),
        resolveSavingThrowFor(10),
        { kind: "condition", condition: inheritedCondition },
      ),
    ).toThrow("condition consequence fields must be own properties");
  });

  it("rejects invalid consequence values even when the save resisted", () => {
    expect(() =>
      applySavingThrowConsequence(
        createSessionState(),
        resolveSavingThrowFor(15),
        { kind: "damage", amount: 0 },
      ),
    ).toThrow("consequence amount must be a positive integer");
  });

  it("keeps the input session and condition immutable", () => {
    const state = createSessionState();
    const before = structuredClone(state);

    const result = applySavingThrowConsequence(
      state,
      resolveSavingThrowFor(10),
      { kind: "condition", condition },
    );

    expect(state).toEqual(before);
    expect(result.state).not.toBe(state);
    expect(result.state.participants["hero-1"].conditions[0]).not.toBe(
      condition,
    );
  });
});
