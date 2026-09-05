import { describe, expect, it } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
  getEncounterReactionDispatchId,
} from "./encounter-state";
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
  return {
    id: getEncounterReactionDispatchId(
      base.triggerId,
      base.actorId,
      base.powerId,
      base.effectId,
    ),
    ...base,
    ...overrides,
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
      [dispatch().id]: dispatch(),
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
});
