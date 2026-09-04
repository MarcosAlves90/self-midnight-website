import { describe, expect, it } from "vitest";

import {
  advanceSessionTurnDurations,
  applySessionEvent,
  createSessionState,
} from "./session-state";

const weakenedTrait = {
  id: "power:power-1:effect:enfraquecer:trait:forca",
  participantId: "hero-1",
  traitId: "forca",
  points: 3,
  maximum: 5,
  source: "power:power-1:effect:enfraquecer",
};

describe("weakened trait session state", () => {
  it("recovers one point at the end of the affected participant turn", () => {
    const state = applySessionEvent(createSessionState(), {
      type: "apply-weakened-trait",
      weakenedTrait,
    }).state;

    const result = advanceSessionTurnDurations(state, "hero-1");

    expect(result.participants["hero-1"].weakenedTraits).toEqual([
      { ...weakenedTrait, points: 2 },
    ]);
  });

  it("does not recover on another participant turn", () => {
    const state = applySessionEvent(createSessionState(), {
      type: "apply-weakened-trait",
      weakenedTrait,
    }).state;

    const result = advanceSessionTurnDurations(state, "villain-1");

    expect(result.participants["hero-1"].weakenedTraits).toEqual([
      weakenedTrait,
    ]);
  });

  it("removes a ledger entry after its last lost point returns", () => {
    const state = applySessionEvent(createSessionState(), {
      type: "apply-weakened-trait",
      weakenedTrait: { ...weakenedTrait, points: 1 },
    }).state;

    const result = advanceSessionTurnDurations(state, "hero-1");

    expect(result.participants["hero-1"].weakenedTraits).toEqual([]);
  });

  it("preserves source descriptors for restorative matching", () => {
    const state = applySessionEvent(createSessionState(), {
      type: "apply-weakened-trait",
      weakenedTrait: { ...weakenedTrait, descriptors: ["doença", "veneno"] },
    }).state;

    expect(state.participants["hero-1"].weakenedTraits).toEqual([
      { ...weakenedTrait, descriptors: ["doença", "veneno"] },
    ]);
  });

  it("rejects duplicate weakened source descriptors after normalization", () => {
    expect(() =>
      applySessionEvent(createSessionState(), {
        type: "apply-weakened-trait",
        weakenedTrait: { ...weakenedTrait, descriptors: ["Doença", "doenca"] },
      }),
    ).toThrow("weakened trait descriptors must not contain duplicates");
  });

  it("allows the same weakened source on different participants", () => {
    const first = applySessionEvent(createSessionState(), {
      type: "apply-weakened-trait",
      weakenedTrait,
    });

    const second = applySessionEvent(first.state, {
      type: "apply-weakened-trait",
      weakenedTrait: { ...weakenedTrait, participantId: "hero-2" },
    });

    expect(second.state.participants["hero-1"].weakenedTraits).toEqual([
      weakenedTrait,
    ]);
    expect(second.state.participants["hero-2"].weakenedTraits).toEqual([
      { ...weakenedTrait, participantId: "hero-2" },
    ]);
  });
});
