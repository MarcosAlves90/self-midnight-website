import { describe, expect, it } from "vitest";

import type { ModifierInstance, Power } from "../../powers";
import type { ProgressiveAfflictionSaveRequest } from "./execute-power-saving-affliction";
import {
  consumeProgressiveAfflictionSchedules,
  createProgressiveAfflictionSchedule,
  enqueueProgressiveAfflictionSchedules,
} from "./progressive-affliction-schedule";

const power: Power = {
  id: "progressive-schedule-power",
  name: "Laço progressivo",
  effects: [
    {
      id: "aflicao",
      name: "Aflição",
      baseCost: 1,
      description: "Condição",
      category: "ataque",
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
    },
  ],
  rank: 5,
  descriptors: [],
  modifiers: [
    {
      id: "progressive-1",
      modifierId: "progressiva",
      modifier: {
        id: "progressiva",
        name: "Progressiva",
        type: "extra",
        costPerRank: 2,
        description: "Aumenta um grau por rodada.",
      },
    } satisfies ModifierInstance,
  ],
};

function request(
  overrides: Partial<ProgressiveAfflictionSaveRequest> = {},
): ProgressiveAfflictionSaveRequest {
  return {
    power,
    actorId: "bob",
    targetId: "alice",
    effectId: "aflicao",
    modifiers: [],
    conditionInstanceIdPrefix: "progressive-1",
    ...overrides,
  };
}

describe("progressive affliction schedule", () => {
  it("derives the next round of the target and a temporal occurrence", () => {
    const schedule = createProgressiveAfflictionSchedule(request(), "1:bob");

    expect(schedule.id).toBe(
      "progressive-affliction:progressive-schedule-power:aflicao:bob:alice:progressive-1",
    );
    expect(schedule.occurrenceId).toBe(`${schedule.id}@1:bob`);
    expect(schedule.initialTurnKey).toBe("1:bob");
    expect(schedule.dueTurnKey).toBe("2:alice");
  });

  it("keeps consecutive applications while deduplicating the same occurrence", () => {
    const first = createProgressiveAfflictionSchedule(request(), "1:bob");
    const repeated = createProgressiveAfflictionSchedule(request(), "1:bob");
    const nextRound = createProgressiveAfflictionSchedule(request(), "2:bob");

    const queued = enqueueProgressiveAfflictionSchedules({ pending: [] }, [
      first,
      repeated,
      nextRound,
    ]);

    expect(queued.pending).toEqual([repeated, nextRound]);
  });

  it("consumes only the exact target turn", () => {
    const first = createProgressiveAfflictionSchedule(request(), "1:bob");
    const nextRound = createProgressiveAfflictionSchedule(request(), "2:bob");
    const queued = enqueueProgressiveAfflictionSchedules({ pending: [] }, [
      first,
      nextRound,
    ]);

    const early = consumeProgressiveAfflictionSchedules(queued, "1:alice");
    expect(early.due).toEqual([]);
    expect(early.state).toBe(queued);

    const due = consumeProgressiveAfflictionSchedules(queued, "2:alice");
    expect(due.due).toEqual([first]);
    expect(due.state.pending).toEqual([nextRound]);
  });

  it("deduplicates a legacy occurrence without occurrenceId", () => {
    const current = createProgressiveAfflictionSchedule(request(), "1:bob");
    const legacy = { ...current };
    delete legacy.occurrenceId;

    const queued = enqueueProgressiveAfflictionSchedules(
      { pending: [legacy] },
      [current],
    );

    expect(queued.pending).toEqual([current]);
  });
});
