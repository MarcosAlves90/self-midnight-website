import { describe, expect, it } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
  getEncounterReactionDispatchId,
} from "./encounter-state";
import { selectNextReactionDispatchForExecution } from "./reaction-dispatch-selection";
import type {
  EncounterEvent,
  EncounterReactionDispatch,
  EncounterState,
} from "./types";

const hero = { id: "hero-1", label: "Hero", initiative: 10 };
const villain = { id: "villain-1", label: "Villain", initiative: 5 };

function trigger(id: string, participantId: string) {
  return { id, kind: "attacked", participantId };
}

function dispatch(
  triggerId: string,
  actorId: string,
  powerId: string,
  priority: number,
): EncounterReactionDispatch {
  return {
    id: getEncounterReactionDispatchId(triggerId, actorId, powerId, "effect-1"),
    triggerId,
    actorId,
    powerId,
    effectId: "effect-1",
    priority,
  };
}

function apply(state: EncounterState, event: EncounterEvent): EncounterState {
  return applyEncounterEvent(state, event).state;
}

function encounterWithDispatches(
  dispatches: readonly EncounterReactionDispatch[],
): EncounterState {
  let state = createEncounterState("encounter-1");
  state = apply(state, { type: "add-participant", participant: hero });
  state = apply(state, { type: "add-participant", participant: villain });
  state = apply(state, { type: "start-encounter" });
  state = apply(state, {
    type: "record-reaction-trigger",
    trigger: trigger("attack-1", hero.id),
  });
  state = apply(state, {
    type: "record-reaction-trigger",
    trigger: trigger("attack-2", villain.id),
  });
  return apply(state, {
    type: "record-reaction-dispatches",
    dispatches,
  });
}

describe("reaction dispatch priority and selection window", () => {
  it("selects the highest priority pending dispatch deterministically", () => {
    const lower = dispatch("attack-1", hero.id, "power-a", 1);
    const higher = dispatch("attack-1", hero.id, "power-b", 10);
    const state = encounterWithDispatches([higher, lower]);
    const before = structuredClone(state);

    const selected = selectNextReactionDispatchForExecution(
      state,
      { authorizedActorIds: [hero.id] },
      { triggerIds: ["attack-1"] },
    );

    expect(selected).toEqual({ ...higher, status: "pending" });
    expect(state).toEqual(before);
  });

  it("uses canonical dispatch id as the tie breaker and filters the window", () => {
    const first = dispatch("attack-1", hero.id, "power-a", 5);
    const second = dispatch("attack-1", hero.id, "power-b", 5);
    const villainDispatch = dispatch("attack-2", villain.id, "power-z", 100);
    const state = encounterWithDispatches([second, villainDispatch, first]);

    expect(
      selectNextReactionDispatchForExecution(
        state,
        { authorizedActorIds: [hero.id] },
        { triggerIds: ["attack-1", "attack-2"] },
      ),
    ).toEqual({ ...first, status: "pending" });
    expect(
      selectNextReactionDispatchForExecution(
        state,
        { authorizedActorIds: [hero.id] },
        { triggerIds: ["attack-2"] },
      ),
    ).toBeUndefined();
  });
});
