import { describe, expect, it } from "vitest";

import { resolveSavingThrow } from "../combat-resolution";
import { createSessionState } from "../session-state";
import {
  applySavingThrowConsequence,
  type SavingThrowConsequence,
} from ".";

describe("combat-consequences public API", () => {
  it("applies an explicit failed-save consequence through the module barrel", () => {
    const resolution = resolveSavingThrow(
      {
        attackerId: "villain-1",
        targetId: "hero-1",
        effectId: "stun-1",
        save: "fortitude",
        modifiers: [],
        difficulty: { label: "CD", value: 15, kind: "cd" },
      },
      () => 10,
    );
    const consequence: SavingThrowConsequence = {
      kind: "damage",
      amount: 2,
    };

    const result = applySavingThrowConsequence(
      createSessionState(),
      resolution,
      consequence,
    );

    expect(result.state.participants["hero-1"].damage).toBe(2);
    expect(result.changed).toBe(true);
  });
});
