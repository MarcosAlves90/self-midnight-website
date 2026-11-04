import { describe, expect, it } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
  getEncounterReactionDispatchId,
  getEncounterReactionDispatchExecutionId,
} from "./encounter-state";
import type { EncounterEvent, EncounterState } from "./types";
import { projectReactionDispatchAudit } from "./reaction-dispatch-audit";

const hero = { id: "hero-1", label: "Hero", initiative: 10 };

function apply(state: EncounterState, event: EncounterEvent): EncounterState {
  return applyEncounterEvent(state, event).state;
}

function dispatch(powerId: string, priority?: number) {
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
    ...(priority === undefined ? {} : { priority }),
  };
}

function stateWithDispatches(): EncounterState {
  let state = createEncounterState("encounter-1");
  state = apply(state, { type: "add-participant", participant: hero });
  state = apply(state, { type: "start-encounter" });
  state = apply(state, {
    type: "record-reaction-trigger",
    trigger: { id: "attack-1", kind: "attacked", participantId: hero.id },
  });
  return apply(state, {
    type: "record-reaction-dispatches",
    dispatches: [
      dispatch("power-d", 1),
      dispatch("power-b", 2),
      dispatch("power-a"),
      dispatch("power-c", 5),
    ],
  });
}

describe("reaction dispatch audit projection", () => {
  it("normalizes and sorts current dispatch state with minimal execution summaries", () => {
    const a = dispatch("power-a");
    const b = dispatch("power-b", 2);
    const c = dispatch("power-c", 5);
    const d = dispatch("power-d", 1);
    let state = stateWithDispatches();
    state = apply(state, {
      type: "claim-reaction-dispatches",
      claims: [
        { dispatchId: b.id, actorId: hero.id, claimId: "claim-b" },
        { dispatchId: c.id, actorId: hero.id, claimId: "claim-c" },
        { dispatchId: d.id, actorId: hero.id, claimId: "claim-d" },
      ],
    });
    state = apply(state, {
      type: "complete-reaction-dispatches",
      dispatchIds: [c.id],
      executions: [
        {
          dispatchId: c.id,
          executionId: getEncounterReactionDispatchExecutionId(c.id, "claim-c"),
          claimId: "claim-c",
          outcome: "succeeded",
          kind: "attack",
          powerId: c.powerId,
          effectId: c.effectId,
          resolutionOutcome: "miss",
        },
      ],
    });
    state = apply(state, {
      type: "release-reaction-dispatches",
      releases: [
        {
          dispatchId: d.id,
          claimId: "claim-d",
          execution: {
            dispatchId: d.id,
            executionId: getEncounterReactionDispatchExecutionId(
              d.id,
              "claim-d",
            ),
            claimId: "claim-d",
            outcome: "failed",
            message: "temporary executor failure",
          },
        },
      ],
    });
    const before = structuredClone(state);

    expect(projectReactionDispatchAudit(state)).toEqual([
      {
        dispatchId: a.id,
        triggerId: a.triggerId,
        actorId: a.actorId,
        powerId: a.powerId,
        effectId: a.effectId,
        priority: 0,
        status: "pending",
      },
      {
        dispatchId: b.id,
        triggerId: b.triggerId,
        actorId: b.actorId,
        powerId: b.powerId,
        effectId: b.effectId,
        priority: 2,
        status: "claimed",
        claimId: "claim-b",
      },
      {
        dispatchId: c.id,
        triggerId: c.triggerId,
        actorId: c.actorId,
        powerId: c.powerId,
        effectId: c.effectId,
        priority: 5,
        status: "completed",
        claimId: "claim-c",
        executionId: getEncounterReactionDispatchExecutionId(c.id, "claim-c"),
        outcome: "succeeded",
        kind: "attack",
        resolutionOutcome: "miss",
      },
      {
        dispatchId: d.id,
        triggerId: d.triggerId,
        actorId: d.actorId,
        powerId: d.powerId,
        effectId: d.effectId,
        priority: 1,
        status: "pending",
        executionId: getEncounterReactionDispatchExecutionId(d.id, "claim-d"),
        outcome: "failed",
        message: "temporary executor failure",
      },
    ]);
    expect(state).toEqual(before);
  });

  it("returns an empty list when the encounter has no dispatches", () => {
    expect(projectReactionDispatchAudit(createEncounterState("empty"))).toEqual(
      [],
    );
  });
});
