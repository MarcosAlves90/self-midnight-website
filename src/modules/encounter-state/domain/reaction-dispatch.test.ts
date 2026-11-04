import { describe, expect, it } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
  getEncounterReactionDispatchId,
  getEncounterReactionDispatchExecutionId,
  getPendingEncounterReactionDispatches,
} from "./encounter-state";
import { selectReactionDispatchForExecution } from "./reaction-dispatch-selection";
import type {
  EncounterEvent,
  EncounterParticipant,
  EncounterReactionDispatch,
  EncounterState,
} from "./types";

const hero: EncounterParticipant = {
  id: "hero-1",
  label: "Hero",
  initiative: 12,
};

const villain: EncounterParticipant = {
  id: "villain-1",
  label: "Villain",
  initiative: 10,
};

function apply(state: EncounterState, event: EncounterEvent): EncounterState {
  return applyEncounterEvent(state, event).state;
}

function startedEncounter(): EncounterState {
  let state = createEncounterState("scene-1");
  state = apply(state, { type: "add-participant", participant: hero });
  state = apply(state, { type: "add-participant", participant: villain });
  return apply(state, { type: "start-encounter" });
}

function startedEncounterWithTrigger(): EncounterState {
  const state = startedEncounter();
  return apply(state, {
    type: "record-reaction-trigger",
    trigger: {
      id: "attack-1",
      kind: "attacked",
      participantId: hero.id,
      sourceParticipantId: villain.id,
    },
  });
}

function dispatch(overrides: Partial<EncounterReactionDispatch> = {}) {
  const base = {
    triggerId: "attack-1",
    actorId: hero.id,
    powerId: "power-1",
    effectId: "effect-1",
  };
  const values = { ...base, ...overrides };
  return {
    ...values,
    id:
      overrides.id ??
      getEncounterReactionDispatchId(
        values.triggerId,
        values.actorId,
        values.powerId,
        values.effectId,
      ),
  } satisfies EncounterReactionDispatch;
}

describe("reaction dispatch ledger", () => {
  it("records a dispatch and treats an identical retry as a no-op", () => {
    const initial = startedEncounterWithTrigger();
    const event: EncounterEvent = {
      type: "record-reaction-dispatches",
      dispatches: [dispatch()],
    };

    const recorded = applyEncounterEvent(initial, event);
    const retried = applyEncounterEvent(recorded.state, event);

    expect(recorded.changed).toBe(true);
    expect(recorded.state.reactionDispatchesById).toEqual({
      [dispatch().id]: { ...dispatch(), status: "pending" },
    });
    expect(retried.changed).toBe(false);
    expect(retried.state).toBe(recorded.state);
  });

  it("preserves the previous state and rejects an unrecorded trigger", () => {
    const state = startedEncounter();

    expect(() =>
      applyEncounterEvent(state, {
        type: "record-reaction-dispatches",
        dispatches: [dispatch()],
      }),
    ).toThrow("reaction trigger was not recorded");
    expect(state.reactionDispatchesById).toBeUndefined();
  });

  it("rejects actor mismatches and noncanonical ids", () => {
    const state = startedEncounterWithTrigger();

    expect(() =>
      applyEncounterEvent(state, {
        type: "record-reaction-dispatches",
        dispatches: [dispatch({ actorId: villain.id })],
      }),
    ).toThrow("reaction dispatch actor does not match trigger participant");

    expect(() =>
      applyEncounterEvent(state, {
        type: "record-reaction-dispatches",
        dispatches: [
          dispatch({
            powerId: "power-2",
            id: dispatch().id,
          }),
        ],
      }),
    ).toThrow("reaction dispatch id is not canonical");
  });

  it("selects pending dispatches deterministically and completes them idempotently", () => {
    const initial = startedEncounterWithTrigger();
    const recorded = applyEncounterEvent(initial, {
      type: "record-reaction-dispatches",
      dispatches: [dispatch({ powerId: "power-2" }), dispatch()],
    }).state;

    expect(
      getPendingEncounterReactionDispatches(recorded).map(
        (item) => item.powerId,
      ),
    ).toEqual(["power-1", "power-2"]);

    const claimed = applyEncounterEvent(recorded, {
      type: "claim-reaction-dispatches",
      claims: [
        { dispatchId: dispatch().id, actorId: hero.id, claimId: "worker-1" },
      ],
    } as unknown as EncounterEvent).state;
    const completed = applyEncounterEvent(claimed, {
      type: "complete-reaction-dispatches",
      dispatchIds: [dispatch().id],
    });
    const retried = applyEncounterEvent(completed.state, {
      type: "complete-reaction-dispatches",
      dispatchIds: [dispatch().id],
    });

    expect(getPendingEncounterReactionDispatches(completed.state)).toEqual([
      { ...dispatch({ powerId: "power-2" }), status: "pending" },
    ]);
    expect(completed.state.reactionDispatchesById?.[dispatch().id]).toEqual({
      ...dispatch(),
      status: "completed",
      claimId: "worker-1",
    });
    expect(retried.changed).toBe(false);
    expect(retried.state).toBe(completed.state);
  });

  it("keeps legacy records without status selectable and rejects unknown completions", () => {
    const state = startedEncounterWithTrigger();
    const legacy = {
      ...state,
      reactionDispatchesById: { [dispatch().id]: dispatch() },
    };

    expect(getPendingEncounterReactionDispatches(legacy)).toEqual([
      { ...dispatch(), status: "pending" },
    ]);
    expect(() =>
      applyEncounterEvent(legacy, {
        type: "complete-reaction-dispatches",
        dispatchIds: ["missing-dispatch"],
      }),
    ).toThrow("reaction dispatch was not found");
    expect(legacy.reactionDispatchesById?.[dispatch().id]).toEqual(dispatch());
  });

  it("selects one pending dispatch only for an explicitly authorized actor", () => {
    const initial = startedEncounterWithTrigger();
    const state = applyEncounterEvent(initial, {
      type: "record-reaction-dispatches",
      dispatches: [dispatch()],
    }).state;
    const before = structuredClone(state);

    expect(
      selectReactionDispatchForExecution(state, dispatch().id, {
        authorizedActorIds: [hero.id],
      }),
    ).toEqual({ ...dispatch(), status: "pending" });
    expect(state).toEqual(before);
  });

  it("rejects unknown, unauthorized and completed dispatches", () => {
    const initial = startedEncounterWithTrigger();
    const state = applyEncounterEvent(initial, {
      type: "record-reaction-dispatches",
      dispatches: [dispatch()],
    }).state;

    expect(() =>
      selectReactionDispatchForExecution(state, dispatch().id, {
        authorizedActorIds: [villain.id],
      }),
    ).toThrow("reaction dispatch actor is not authorized");
    expect(() =>
      selectReactionDispatchForExecution(state, "missing-dispatch", {
        authorizedActorIds: [hero.id],
      }),
    ).toThrow("reaction dispatch was not found");

    const claimed = applyEncounterEvent(state, {
      type: "claim-reaction-dispatches",
      claims: [
        { dispatchId: dispatch().id, actorId: hero.id, claimId: "worker-1" },
      ],
    } as unknown as EncounterEvent).state;
    const completed = applyEncounterEvent(claimed, {
      type: "complete-reaction-dispatches",
      dispatchIds: [dispatch().id],
    }).state;
    expect(() =>
      selectReactionDispatchForExecution(completed, dispatch().id, {
        authorizedActorIds: [hero.id],
      }),
    ).toThrow("reaction dispatch is already completed");
  });

  it("claims a pending dispatch once and rejects a competing claim", () => {
    const initial = startedEncounterWithTrigger();
    const state = applyEncounterEvent(initial, {
      type: "record-reaction-dispatches",
      dispatches: [dispatch()],
    }).state;
    const claimEvent = {
      type: "claim-reaction-dispatches",
      claims: [
        { dispatchId: dispatch().id, actorId: hero.id, claimId: "worker-1" },
      ],
    } as unknown as EncounterEvent;

    const claimed = applyEncounterEvent(state, claimEvent);
    const retried = applyEncounterEvent(claimed.state, claimEvent);

    expect(claimed.state.reactionDispatchesById?.[dispatch().id]).toEqual({
      ...dispatch(),
      status: "claimed",
      claimId: "worker-1",
    });
    expect(retried.changed).toBe(false);
    expect(retried.state).toBe(claimed.state);
    expect(() =>
      selectReactionDispatchForExecution(claimed.state, dispatch().id, {
        authorizedActorIds: [hero.id],
      }),
    ).toThrow("reaction dispatch is already claimed");
    expect(() =>
      applyEncounterEvent(claimed.state, {
        type: "claim-reaction-dispatches",
        claims: [
          { dispatchId: dispatch().id, actorId: hero.id, claimId: "worker-2" },
        ],
      } as unknown as EncounterEvent),
    ).toThrow("reaction dispatch is already claimed");
    expect(() =>
      applyEncounterEvent(state, {
        type: "claim-reaction-dispatches",
        claims: [
          {
            dispatchId: dispatch().id,
            actorId: villain.id,
            claimId: "worker-2",
          },
        ],
      } as unknown as EncounterEvent),
    ).toThrow("reaction dispatch actor does not match dispatch actor");
  });

  it("releases a claim idempotently and allows a later reclaim", () => {
    const initial = startedEncounterWithTrigger();
    const state = applyEncounterEvent(initial, {
      type: "record-reaction-dispatches",
      dispatches: [dispatch()],
    }).state;
    const claimed = applyEncounterEvent(state, {
      type: "claim-reaction-dispatches",
      claims: [
        { dispatchId: dispatch().id, actorId: hero.id, claimId: "worker-1" },
      ],
    } as unknown as EncounterEvent).state;
    const releaseEvent = {
      type: "release-reaction-dispatches",
      releases: [{ dispatchId: dispatch().id, claimId: "worker-1" }],
    } as unknown as EncounterEvent;

    const released = applyEncounterEvent(claimed, releaseEvent);
    const retried = applyEncounterEvent(released.state, releaseEvent);
    const reclaimed = applyEncounterEvent(released.state, {
      type: "claim-reaction-dispatches",
      claims: [
        { dispatchId: dispatch().id, actorId: hero.id, claimId: "worker-2" },
      ],
    } as unknown as EncounterEvent);

    expect(released.state.reactionDispatchesById?.[dispatch().id]).toEqual({
      ...dispatch(),
      status: "pending",
    });
    expect(retried.changed).toBe(false);
    expect(retried.state).toBe(released.state);
    expect(reclaimed.state.reactionDispatchesById?.[dispatch().id]).toEqual({
      ...dispatch(),
      status: "claimed",
      claimId: "worker-2",
    });
  });

  it("rejects release from a different claim and never reopens completion", () => {
    const initial = startedEncounterWithTrigger();
    const state = applyEncounterEvent(initial, {
      type: "record-reaction-dispatches",
      dispatches: [dispatch()],
    }).state;
    const claimed = applyEncounterEvent(state, {
      type: "claim-reaction-dispatches",
      claims: [
        { dispatchId: dispatch().id, actorId: hero.id, claimId: "worker-1" },
      ],
    } as unknown as EncounterEvent).state;

    expect(() =>
      applyEncounterEvent(claimed, {
        type: "release-reaction-dispatches",
        releases: [{ dispatchId: dispatch().id, claimId: "worker-2" }],
      } as unknown as EncounterEvent),
    ).toThrow("reaction dispatch claim does not match active claim");
    expect(claimed.reactionDispatchesById?.[dispatch().id]).toEqual({
      ...dispatch(),
      status: "claimed",
      claimId: "worker-1",
    });

    const completed = applyEncounterEvent(claimed, {
      type: "complete-reaction-dispatches",
      dispatchIds: [dispatch().id],
    }).state;
    expect(() =>
      applyEncounterEvent(completed, {
        type: "release-reaction-dispatches",
        releases: [{ dispatchId: dispatch().id, claimId: "worker-1" }],
      } as unknown as EncounterEvent),
    ).toThrow("reaction dispatch is already completed");
  });

  it("requires a claim before completion and keeps completion idempotent", () => {
    const initial = startedEncounterWithTrigger();
    const state = applyEncounterEvent(initial, {
      type: "record-reaction-dispatches",
      dispatches: [dispatch()],
    }).state;

    expect(() =>
      applyEncounterEvent(state, {
        type: "complete-reaction-dispatches",
        dispatchIds: [dispatch().id],
      }),
    ).toThrow("reaction dispatch must be claimed before completing");

    const claimed = applyEncounterEvent(state, {
      type: "claim-reaction-dispatches",
      claims: [
        { dispatchId: dispatch().id, actorId: hero.id, claimId: "worker-1" },
      ],
    } as unknown as EncounterEvent).state;
    const completed = applyEncounterEvent(claimed, {
      type: "complete-reaction-dispatches",
      dispatchIds: [dispatch().id],
    });
    const retried = applyEncounterEvent(completed.state, {
      type: "complete-reaction-dispatches",
      dispatchIds: [dispatch().id],
    });

    expect(completed.state.reactionDispatchesById?.[dispatch().id]).toEqual({
      ...dispatch(),
      status: "completed",
      claimId: "worker-1",
    });
    expect(retried.changed).toBe(false);
    expect(retried.state).toBe(completed.state);
  });

  it("rejects a completion envelope from a different claim without partial mutation", () => {
    const initial = startedEncounterWithTrigger();
    const state = applyEncounterEvent(initial, {
      type: "record-reaction-dispatches",
      dispatches: [dispatch()],
    }).state;
    const claimed = applyEncounterEvent(state, {
      type: "claim-reaction-dispatches",
      claims: [
        { dispatchId: dispatch().id, actorId: hero.id, claimId: "worker-1" },
      ],
    } as unknown as EncounterEvent).state;
    const before = structuredClone(claimed);

    expect(() =>
      applyEncounterEvent(claimed, {
        type: "complete-reaction-dispatches",
        dispatchIds: [dispatch().id],
        executions: [
          {
            dispatchId: dispatch().id,
            executionId: getEncounterReactionDispatchExecutionId(
              dispatch().id,
              "worker-2",
            ),
            claimId: "worker-2",
            outcome: "succeeded",
            kind: "saving-throw",
            powerId: "power-1",
            effectId: "effect-1",
            resolutionOutcome: "failed",
          },
        ],
      } as unknown as EncounterEvent),
    ).toThrow("reaction dispatch execution claim does not match active claim");
    expect(claimed).toEqual(before);

    expect(() =>
      applyEncounterEvent(claimed, {
        type: "complete-reaction-dispatches",
        dispatchIds: [dispatch().id],
        executions: [
          {
            dispatchId: dispatch().id,
            executionId: getEncounterReactionDispatchExecutionId(
              dispatch().id,
              "worker-1",
            ),
            claimId: "worker-1",
            outcome: "succeeded",
            kind: "saving-throw",
            powerId: "other-power",
            effectId: "effect-1",
            resolutionOutcome: "failed",
          },
        ],
      } as unknown as EncounterEvent),
    ).toThrow("reaction dispatch execution power does not match dispatch");
    expect(claimed).toEqual(before);
  });

  it("rejects a duplicate dispatch with conflicting priority metadata", () => {
    const initial = startedEncounterWithTrigger();
    const state = applyEncounterEvent(initial, {
      type: "record-reaction-dispatches",
      dispatches: [dispatch({ priority: 1 })],
    }).state;

    expect(() =>
      applyEncounterEvent(state, {
        type: "record-reaction-dispatches",
        dispatches: [
          {
            ...dispatch(),
            priority: 10,
          } as unknown as EncounterReactionDispatch,
        ],
      }),
    ).toThrow("reaction dispatch metadata conflicts");
  });
});
