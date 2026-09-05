import { describe, expect, it } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
  getEncounterReactionDispatchId,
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

    const completed = applyEncounterEvent(recorded, {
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

    const completed = applyEncounterEvent(state, {
      type: "complete-reaction-dispatches",
      dispatchIds: [dispatch().id],
    }).state;
    expect(() =>
      selectReactionDispatchForExecution(completed, dispatch().id, {
        authorizedActorIds: [hero.id],
      }),
    ).toThrow("reaction dispatch is already completed");
  });
});
