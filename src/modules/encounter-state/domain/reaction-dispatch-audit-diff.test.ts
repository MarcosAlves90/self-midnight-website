import { describe, expect, it } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
  getEncounterReactionDispatchId,
} from "./encounter-state";
import type { EncounterEvent, EncounterState } from "./types";
import { diffReactionDispatchAudit } from "./reaction-dispatch-audit-diff";

const hero = { id: "hero-1", label: "Hero", initiative: 10 };

function apply(state: EncounterState, event: EncounterEvent): EncounterState {
  return applyEncounterEvent(state, event).state;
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

function createStartedState(): EncounterState {
  let state = createEncounterState("encounter-1");
  state = apply(state, { type: "add-participant", participant: hero });
  state = apply(state, { type: "start-encounter" });
  return apply(state, {
    type: "record-reaction-trigger",
    trigger: { id: "attack-1", kind: "attacked", participantId: hero.id },
  });
}

function stateWithDispatches(): EncounterState {
  return apply(createStartedState(), {
    type: "record-reaction-dispatches",
    dispatches: [dispatch("power-b"), dispatch("power-a")],
  });
}

describe("reaction dispatch audit diff", () => {
  it("reports a new dispatch with only its current projected snapshot", () => {
    const before = createStartedState();
    const after = apply(before, {
      type: "record-reaction-dispatches",
      dispatches: [dispatch("power-a")],
    });

    expect(diffReactionDispatchAudit(before, after)).toEqual([
      {
        kind: "created",
        dispatchId: dispatch("power-a").id,
        current: expect.objectContaining({
          dispatchId: dispatch("power-a").id,
          status: "pending",
          priority: 0,
        }),
      },
    ]);
  });

  it("reports status and claim changes with previous and current snapshots", () => {
    const before = stateWithDispatches();
    const target = dispatch("power-a");
    const after = apply(before, {
      type: "claim-reaction-dispatches",
      claims: [{ dispatchId: target.id, actorId: hero.id, claimId: "claim-a" }],
    });
    const beforeSnapshot = structuredClone(before);
    const afterSnapshot = structuredClone(after);

    expect(diffReactionDispatchAudit(before, after)).toEqual([
      {
        kind: "updated",
        dispatchId: target.id,
        previous: expect.objectContaining({
          dispatchId: target.id,
          status: "pending",
        }),
        current: expect.objectContaining({
          dispatchId: target.id,
          status: "claimed",
          claimId: "claim-a",
        }),
      },
    ]);
    expect(before).toEqual(beforeSnapshot);
    expect(after).toEqual(afterSnapshot);
  });

  it("reports removal and keeps changes ordered by dispatch id", () => {
    const before = stateWithDispatches();
    const added = dispatch("power-c");
    const after = {
      ...before,
      reactionDispatchesById: {
        [dispatch("power-b").id]:
          before.reactionDispatchesById?.[dispatch("power-b").id]!,
        [added.id]: added,
      },
    };

    expect(diffReactionDispatchAudit(before, after)).toEqual([
      {
        kind: "removed",
        dispatchId: dispatch("power-a").id,
        previous: expect.objectContaining({
          dispatchId: dispatch("power-a").id,
        }),
      },
      {
        kind: "created",
        dispatchId: added.id,
        current: expect.objectContaining({
          dispatchId: added.id,
          status: "pending",
        }),
      },
    ]);
  });

  it("returns no changes for equivalent snapshots", () => {
    const state = stateWithDispatches();
    expect(diffReactionDispatchAudit(state, structuredClone(state))).toEqual(
      [],
    );
  });
});
