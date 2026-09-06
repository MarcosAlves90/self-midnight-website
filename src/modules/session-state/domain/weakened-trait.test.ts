import { describe, expect, it } from "vitest";

import {
  advanceSessionTurnDurations,
  applySessionEvent,
  createSessionState,
  getWeakenedTraitPoints,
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

  it("recovers one aggregate point when multiple sources weaken one trait", () => {
    let state = createSessionState();
    state = applySessionEvent(state, {
      type: "apply-weakened-trait",
      weakenedTrait: { ...weakenedTrait, id: "weak-1", points: 2 },
    }).state;
    state = applySessionEvent(state, {
      type: "apply-weakened-trait",
      weakenedTrait: { ...weakenedTrait, id: "weak-2", points: 3 },
    }).state;

    const result = advanceSessionTurnDurations(state, "hero-1");

    expect(getWeakenedTraitPoints(result, "hero-1", "forca")).toBe(4);
    expect(result.participants["hero-1"].weakenedTraits).toEqual([
      { ...weakenedTrait, id: "weak-1", points: 1 },
      { ...weakenedTrait, id: "weak-2", points: 3 },
    ]);
  });

  it("shares the recovery budget across localized and acronym ability aliases", () => {
    let state = createSessionState();
    state = applySessionEvent(state, {
      type: "apply-weakened-trait",
      weakenedTrait: {
        ...weakenedTrait,
        id: "weak-forca",
        traitId: "forca",
        points: 2,
      },
    }).state;
    state = applySessionEvent(state, {
      type: "apply-weakened-trait",
      weakenedTrait: {
        ...weakenedTrait,
        id: "weak-strength",
        traitId: "FOR",
        points: 2,
      },
    }).state;

    const result = advanceSessionTurnDurations(state, "hero-1");

    expect(getWeakenedTraitPoints(result, "hero-1", "FOR")).toBe(3);
  });

  it("does not let a progressive source consume recovery for the same trait", () => {
    let state = createSessionState();
    state = applySessionEvent(state, {
      type: "apply-weakened-trait",
      weakenedTrait: {
        ...weakenedTrait,
        id: "weak-progressive",
        points: 2,
        progressive: true,
      },
    }).state;
    state = applySessionEvent(state, {
      type: "apply-weakened-trait",
      weakenedTrait: { ...weakenedTrait, id: "weak-regular", points: 2 },
    }).state;

    const result = advanceSessionTurnDurations(state, "hero-1");

    expect(result.participants["hero-1"].weakenedTraits).toEqual([
      {
        ...weakenedTrait,
        id: "weak-progressive",
        points: 2,
        progressive: true,
      },
      { ...weakenedTrait, id: "weak-regular", points: 1 },
    ]);
  });

  it("does not mutate the input state while recovering weakened traits", () => {
    let state = createSessionState();
    state = applySessionEvent(state, {
      type: "apply-weakened-trait",
      weakenedTrait: { ...weakenedTrait, id: "weak-1", points: 2 },
    }).state;
    state = applySessionEvent(state, {
      type: "apply-weakened-trait",
      weakenedTrait: { ...weakenedTrait, id: "weak-2", points: 3 },
    }).state;
    const stateBeforeRecovery = structuredClone(state);

    const result = advanceSessionTurnDurations(state, "hero-1");

    expect(state).toEqual(stateBeforeRecovery);
    expect(result).not.toBe(state);
    expect(result.participants["hero-1"].weakenedTraits).not.toBe(
      state.participants["hero-1"].weakenedTraits,
    );
  });

  it("recovers one point independently for each distinct weakened trait", () => {
    let state = createSessionState();
    state = applySessionEvent(state, {
      type: "apply-weakened-trait",
      weakenedTrait: {
        ...weakenedTrait,
        id: "weak-forca",
        traitId: "forca",
        points: 2,
      },
    }).state;
    state = applySessionEvent(state, {
      type: "apply-weakened-trait",
      weakenedTrait: {
        ...weakenedTrait,
        id: "weak-agilidade",
        traitId: "agilidade",
        points: 2,
      },
    }).state;

    const result = advanceSessionTurnDurations(state, "hero-1");

    expect(getWeakenedTraitPoints(result, "hero-1", "forca")).toBe(1);
    expect(getWeakenedTraitPoints(result, "hero-1", "agilidade")).toBe(1);
  });
});
