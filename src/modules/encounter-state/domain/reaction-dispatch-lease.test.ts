import { describe, expect, it } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
  getEncounterReactionDispatchId,
} from "./encounter-state";
import type { EncounterEvent, EncounterState } from "./types";
import { planExpiredReactionDispatchReleases } from "./reaction-dispatch-lease";

const hero = { id: "hero-1", label: "Hero", initiative: 10 };

function apply(state: EncounterState, event: EncounterEvent): EncounterState {
  return applyEncounterEvent(state, event).state;
}

function createStartedState(): EncounterState {
  let state = createEncounterState("encounter-1");
  state = apply(state, { type: "add-participant", participant: hero });
  state = apply(state, { type: "start-encounter" });
  state = apply(state, {
    type: "record-reaction-trigger",
    trigger: { id: "attack-1", kind: "attacked", participantId: hero.id },
  });
  return state;
}

function dispatch(powerId: string) {
  return {
    id: getEncounterReactionDispatchId(
      "attack-1",
      hero.id,
      powerId,
      "effect-1",
    ),
    triggerId: "attack-1",
    actorId: hero.id,
    powerId,
    effectId: "effect-1",
  };
}

function stateWithDispatches(): EncounterState {
  return apply(createStartedState(), {
    type: "record-reaction-dispatches",
    dispatches: [
      dispatch("power-a"),
      dispatch("power-b"),
      dispatch("power-c"),
      dispatch("power-d"),
    ],
  });
}

describe("reaction dispatch lease expiry", () => {
  it("plans deterministic releases only for matching stale active claims", () => {
    const first = dispatch("power-a");
    const second = dispatch("power-b");
    let state = stateWithDispatches();
    state = apply(state, {
      type: "claim-reaction-dispatches",
      claims: [
        { dispatchId: second.id, actorId: hero.id, claimId: "claim-b" },
        { dispatchId: first.id, actorId: hero.id, claimId: "claim-a" },
      ],
    });
    const before = structuredClone(state);

    expect(
      planExpiredReactionDispatchReleases(
        state,
        [
          { dispatchId: second.id, claimId: "claim-b", claimedAt: 1_000 },
          { dispatchId: first.id, claimId: "claim-a", claimedAt: 1_000 },
        ],
        { now: 2_000, maxAgeMs: 500 },
      ),
    ).toEqual([
      { dispatchId: first.id, claimId: "claim-a" },
      { dispatchId: second.id, claimId: "claim-b" },
    ]);
    expect(state).toEqual(before);
  });

  it("ignores fresh, future, mismatched, missing, pending and completed leases", () => {
    const first = dispatch("power-a");
    const second = dispatch("power-b");
    let state = stateWithDispatches();
    state = apply(state, {
      type: "claim-reaction-dispatches",
      claims: [{ dispatchId: first.id, actorId: hero.id, claimId: "claim-a" }],
    });
    state = apply(state, {
      type: "complete-reaction-dispatches",
      dispatchIds: [first.id],
    });
    const third = dispatch("power-c");
    const fourth = dispatch("power-d");
    state = apply(state, {
      type: "claim-reaction-dispatches",
      claims: [
        { dispatchId: third.id, actorId: hero.id, claimId: "claim-c" },
        { dispatchId: fourth.id, actorId: hero.id, claimId: "claim-d" },
      ],
    });

    expect(
      planExpiredReactionDispatchReleases(
        state,
        [
          { dispatchId: first.id, claimId: "claim-a", claimedAt: 1_000 },
          { dispatchId: second.id, claimId: "claim-b", claimedAt: 1_000 },
          { dispatchId: "missing", claimId: "claim-m", claimedAt: 1_000 },
          { dispatchId: third.id, claimId: "claim-c", claimedAt: 1_900 },
          { dispatchId: fourth.id, claimId: "claim-d", claimedAt: 2_100 },
        ],
        { now: 2_000, maxAgeMs: 1_000 },
      ),
    ).toEqual([]);

    let claimed = stateWithDispatches();
    claimed = apply(claimed, {
      type: "claim-reaction-dispatches",
      claims: [
        { dispatchId: second.id, actorId: hero.id, claimId: "claim-b" },
        {
          dispatchId: dispatch("power-c").id,
          actorId: hero.id,
          claimId: "claim-c",
        },
      ],
    });
    expect(
      planExpiredReactionDispatchReleases(
        claimed,
        [
          { dispatchId: second.id, claimId: "wrong", claimedAt: 1_000 },
          {
            dispatchId: dispatch("power-c").id,
            claimId: "claim-c",
            claimedAt: 1_900,
          },
        ],
        { now: 2_000, maxAgeMs: 500 },
      ),
    ).toEqual([]);
  });

  it("rejects invalid policy, lease fields and duplicate dispatch ids", () => {
    const state = stateWithDispatches();
    const validLease = {
      dispatchId: dispatch("power-a").id,
      claimId: "claim-a",
      claimedAt: 1_000,
    };

    expect(() =>
      planExpiredReactionDispatchReleases(state, [validLease, validLease], {
        now: 2_000,
        maxAgeMs: 500,
      }),
    ).toThrow("reaction dispatch lease is duplicated");
    expect(() =>
      planExpiredReactionDispatchReleases(state, [validLease], {
        now: Number.NaN,
        maxAgeMs: 500,
      }),
    ).toThrow("reaction dispatch expiry now must be finite");
    expect(() =>
      planExpiredReactionDispatchReleases(state, [validLease], {
        now: 2_000,
        maxAgeMs: -1,
      }),
    ).toThrow("reaction dispatch max age must be a non-negative finite number");
    expect(() =>
      planExpiredReactionDispatchReleases(
        state,
        [{ ...validLease, claimedAt: Number.POSITIVE_INFINITY }],
        { now: 2_000, maxAgeMs: 500 },
      ),
    ).toThrow("reaction dispatch claimed at must be finite");
  });
});
