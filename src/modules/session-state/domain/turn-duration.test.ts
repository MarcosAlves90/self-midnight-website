import { describe, expect, it } from "vitest";

import {
  advanceSessionTurnDurations,
  applySessionEvent,
  createSessionState,
} from "./session-state";

function condition(id: string, participantId: string, remaining: number) {
  return {
    id,
    participantId,
    conditionId: id,
    label: id,
    components: ["condition"],
    duration: { kind: "turns" as const, remaining },
  };
}

describe("advanceSessionTurnDurations", () => {
  it("expires a one-turn condition when its participant ends a turn", () => {
    let state = createSessionState();
    state = applySessionEvent(state, {
      type: "apply-condition",
      condition: condition("tonto", "hero-1", 1),
    }).state;

    const result = advanceSessionTurnDurations(state, "hero-1");

    expect(result.participants["hero-1"].conditions).toEqual([]);
  });

  it("only decrements durations owned by the participant whose turn ended", () => {
    let state = createSessionState();
    state = applySessionEvent(state, {
      type: "apply-condition",
      condition: condition("hero-condition", "hero-1", 2),
    }).state;
    state = applySessionEvent(state, {
      type: "apply-condition",
      condition: condition("villain-condition", "villain-1", 2),
    }).state;

    const result = advanceSessionTurnDurations(state, "hero-1");

    expect(result.participants["hero-1"].conditions[0].duration).toEqual({
      kind: "turns",
      remaining: 1,
    });
    expect(result.participants["villain-1"].conditions[0].duration).toEqual({
      kind: "turns",
      remaining: 2,
    });
  });

  it("does not mutate the input state", () => {
    let state = createSessionState();
    state = applySessionEvent(state, {
      type: "apply-condition",
      condition: condition("tonto", "hero-1", 1),
    }).state;
    const before = structuredClone(state);

    advanceSessionTurnDurations(state, "hero-1");

    expect(state).toEqual(before);
  });
});
