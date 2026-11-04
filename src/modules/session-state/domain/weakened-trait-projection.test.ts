import { describe, expect, it } from "vitest";

import {
  applySessionEvent,
  createSessionState,
  getWeakenedTraitPoints,
} from "./session-state";

function apply(
  state: ReturnType<typeof createSessionState>,
  id: string,
  participantId: string,
  traitId: string,
  points: number,
) {
  return applySessionEvent(state, {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id,
      participantId,
      traitId,
      points,
      maximum: 5,
      source: `power:${id}`,
    },
  }).state;
}

describe("getWeakenedTraitPoints", () => {
  it("sums only active losses for the same participant and trait", () => {
    let state = createSessionState();
    state = apply(state, "weak-1", "hero-1", "INT", 2);
    state = apply(state, "weak-2", "hero-1", "int", 1);
    state = apply(state, "weak-3", "hero-1", "AGI", 4);
    state = apply(state, "weak-4", "villain-1", "INT", 4);

    expect(getWeakenedTraitPoints(state, "hero-1", "INT")).toBe(3);
    expect(getWeakenedTraitPoints(state, "hero-1", "AGI")).toBe(4);
    expect(getWeakenedTraitPoints(state, "villain-1", "INT")).toBe(4);
    expect(getWeakenedTraitPoints(state, "hero-1", "FOR")).toBe(0);
  });
});
