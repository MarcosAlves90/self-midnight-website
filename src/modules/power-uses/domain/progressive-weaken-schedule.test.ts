import { describe, expect, it } from "vitest";

import type { ModifierInstance, Power } from "../../powers";
import type { ProgressivePowerWeakenRequest } from "./execute-power-attack-weaken";
import {
  consumeProgressivePowerWeakenSchedules,
  createProgressivePowerWeakenSchedule,
  createProgressivePowerWeakenScheduleForNextTurn,
  enqueueProgressivePowerWeakenSchedules,
} from "./progressive-weaken-schedule";

const power: Power = {
  id: "progressive-weaken-schedule-power",
  name: "Dreno progressivo",
  effects: [
    {
      id: "enfraquecer",
      name: "Enfraquecer",
      baseCost: 1,
      description: "Reduz uma característica",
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
        description: "Enfraquece novamente no fim do turno.",
      },
    } satisfies ModifierInstance,
  ],
};

function request(
  overrides: Partial<ProgressivePowerWeakenRequest> = {},
): ProgressivePowerWeakenRequest {
  return {
    power,
    actorId: "bob",
    targetId: "alice",
    effectId: "enfraquecer",
    traitId: "forca",
    resistanceModifiers: [],
    ...overrides,
  };
}

describe("progressive weaken schedule", () => {
  it("keeps the target occurrence separate from the application turn", () => {
    const schedule = createProgressivePowerWeakenSchedule(
      request(),
      "1:bob",
      "1:alice",
    );

    expect(schedule.id).toBe(
      "progressive-weaken:progressive-weaken-schedule-power:enfraquecer:bob:alice:forca",
    );
    expect(schedule.occurrenceId).toBe(`${schedule.id}@1:bob`);
    expect(schedule.initialTurnKey).toBe("1:bob");
    expect(schedule.dueTurnKey).toBe("1:alice");
  });

  it("rejects an effect rank above the allocated power rank", () => {
    expect(() =>
      createProgressivePowerWeakenSchedule(
        request({ effectRank: power.rank + 1 }),
        "1:bob",
        "1:alice",
      ),
    ).toThrow(
      "progressive weaken effect rank must be a non-negative rank within power rank",
    );
  });

  it("moves maintenance to the next target turn after the current one", () => {
    const next = createProgressivePowerWeakenScheduleForNextTurn(
      request(),
      "1:alice",
    );

    expect(next.initialTurnKey).toBe("1:alice");
    expect(next.dueTurnKey).toBe("2:alice");
  });

  it("keeps consecutive occurrences and consumes only the exact due turn", () => {
    const current = createProgressivePowerWeakenSchedule(
      request(),
      "1:bob",
      "1:alice",
    );
    const next = createProgressivePowerWeakenSchedule(
      request(),
      "1:alice",
      "2:alice",
    );
    const queued = enqueueProgressivePowerWeakenSchedules({ pending: [] }, [
      current,
      current,
      next,
    ]);

    expect(queued.pending).toEqual([current, next]);
    const due = consumeProgressivePowerWeakenSchedules(queued, "1:alice");
    expect(due.due).toEqual([current]);
    expect(due.state.pending).toEqual([next]);
  });

  it("deduplicates a legacy occurrence without occurrenceId", () => {
    const current = createProgressivePowerWeakenSchedule(
      request(),
      "1:bob",
      "1:alice",
    );
    const legacy = { ...current };
    delete legacy.occurrenceId;

    const queued = enqueueProgressivePowerWeakenSchedules(
      { pending: [legacy] },
      [current],
    );

    expect(queued.pending).toEqual([current]);
  });
});
