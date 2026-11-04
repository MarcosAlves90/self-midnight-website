import { describe, expect, it } from "vitest";

import type { ModifierInstance, Power } from "../../powers";
import type { ProgressiveSimultaneousPowerWeakenRequest } from "./execute-progressive-simultaneous-weaken";
import {
  consumeProgressiveSimultaneousWeakenSchedules,
  createProgressiveSimultaneousWeakenSchedule,
  createProgressiveSimultaneousWeakenScheduleForNextTurn,
  enqueueProgressiveSimultaneousWeakenSchedules,
} from "./progressive-simultaneous-weaken-schedule";

const power: Power = {
  id: "progressive-simultaneous-weaken-schedule-power",
  name: "Dreno progressivo em conjunto",
  effects: [
    {
      id: "enfraquecer",
      name: "Enfraquecer",
      baseCost: 1,
      description: "Reduz características em conjunto",
      category: "ataque",
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
    },
  ],
  rank: 5,
  descriptors: [],
  modifiers: [
    ...(["amplo", "simultaneo", "progressiva"] as const).map(
      (modifierId, index) =>
        ({
          id: `${modifierId}-${index}`,
          modifierId,
          modifier: {
            id: modifierId,
            name: modifierId,
            type: "extra",
            costPerRank: 1,
            description: modifierId,
          },
        }) satisfies ModifierInstance,
    ),
  ],
};

function request(
  overrides: Partial<ProgressiveSimultaneousPowerWeakenRequest> = {},
): ProgressiveSimultaneousPowerWeakenRequest {
  return {
    power,
    actorId: "bob",
    targetId: "alice",
    effectId: "enfraquecer",
    traitIds: ["forca", "agilidade"],
    resistanceModifiers: [],
    ...overrides,
  };
}

describe("progressive simultaneous weaken schedule", () => {
  it("uses a canonical identity independent of trait order", () => {
    const first = createProgressiveSimultaneousWeakenSchedule(
      request(),
      "1:bob",
      "1:alice",
    );
    const second = createProgressiveSimultaneousWeakenSchedule(
      request({ traitIds: ["agilidade", "forca"] }),
      "1:bob",
      "1:alice",
    );

    expect(first.id).toBe(second.id);
    expect(first.id).toBe(
      'progressive-simultaneous-weaken:progressive-simultaneous-weaken-schedule-power:enfraquecer:bob:alice:["agilidade","forca"]',
    );
  });

  it("moves maintenance to the next target turn after the current one", () => {
    const next = createProgressiveSimultaneousWeakenScheduleForNextTurn(
      request(),
      "1:alice",
    );

    expect(next.initialTurnKey).toBe("1:alice");
    expect(next.dueTurnKey).toBe("2:alice");
  });

  it("keeps occurrences and consumes only the exact due turn", () => {
    const current = createProgressiveSimultaneousWeakenSchedule(
      request(),
      "1:bob",
      "1:alice",
    );
    const next = createProgressiveSimultaneousWeakenSchedule(
      request(),
      "1:alice",
      "2:alice",
    );
    const queued = enqueueProgressiveSimultaneousWeakenSchedules(
      { pending: [] },
      [current, current, next],
    );

    expect(queued.pending).toEqual([current, next]);
    const due = consumeProgressiveSimultaneousWeakenSchedules(
      queued,
      "1:alice",
    );
    expect(due.due).toEqual([current]);
    expect(due.state.pending).toEqual([next]);
  });

  it("rejects repeated trait ids because one shared save must have one set", () => {
    expect(() =>
      createProgressiveSimultaneousWeakenSchedule(
        request({ traitIds: ["forca", "forca"] }),
        "1:bob",
        "1:alice",
      ),
    ).toThrow("progressive simultaneous weaken trait ids must be unique");
  });
});
