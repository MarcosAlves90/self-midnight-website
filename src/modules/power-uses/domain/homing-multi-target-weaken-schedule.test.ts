import { describe, expect, it } from "vitest";

import type { Power } from "../../powers";
import type {
  PowerHomingMultiTargetWeakenRequest,
  PowerHomingMultiTargetWeakenUse,
} from "./execute-power-attack-homing-multi-target-weaken";
import {
  breakHomingMultiTargetWeakenSchedules,
  consumeHomingMultiTargetWeakenSchedules,
  createHomingMultiTargetWeakenSchedule,
  enqueueHomingMultiTargetWeakenSchedules,
  validateHomingMultiTargetWeakenScheduleState,
} from "./homing-multi-target-weaken-schedule";

const power: Power = {
  id: "homing-weaken-power",
  name: "Dreno teleguiado",
  effects: [
    {
      id: "enfraquecer",
      name: "Enfraquecer",
      baseCost: 1,
      description: "Ataque à distância",
      category: "ataque",
      action: "padrao",
      range: "distancia",
      duration: "instantaneo",
    },
  ],
  rank: 5,
  descriptors: [],
  modifiers: [
    {
      id: "homing-1",
      modifierId: "teleguiado",
      modifier: {
        id: "teleguiado",
        name: "Teleguiado",
        type: "extra",
        costPerRank: 1,
        isFlat: true,
        description: "Tenta novamente no próximo turno",
      },
    },
  ],
};

function weakenUse(
  targetId: string,
  effectRank = 3,
): PowerHomingMultiTargetWeakenUse {
  return {
    use: {
      use: {
        power,
        actorId: "alice",
        targetId,
        rule: { effectId: "enfraquecer", actionType: "standard" },
        modifiers: [],
        targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
      },
      traitId: "forca",
      resistanceModifiers: [],
    },
    effectRank,
  };
}

function request(nextTurnKey = "2:alice"): PowerHomingMultiTargetWeakenRequest {
  return {
    uses: [weakenUse("bob"), weakenUse("cara", 2)],
    attemptsRemaining: 1,
    nextTurnKey,
  };
}

describe("homing multi-target weaken schedule", () => {
  it("creates a stable occurrence and preserves the selected rank and trait", () => {
    const schedule = createHomingMultiTargetWeakenSchedule(request(), "bob");

    expect(schedule).toMatchObject({
      id: "homing-multi-target-weaken:homing-weaken-power:enfraquecer:alice:bob",
      occurrenceId:
        "homing-multi-target-weaken:homing-weaken-power:enfraquecer:alice:bob@2:alice",
      targetId: "bob",
      dueTurnKey: "2:alice",
      request: request(),
    });
    expect(schedule.request.uses[0]).toMatchObject({
      effectRank: 3,
      use: { traitId: "forca" },
    });
  });

  it("preserves an explicit action group and rejects an empty one", () => {
    const schedule = createHomingMultiTargetWeakenSchedule(
      request(),
      "bob",
      "action-1",
      "occurrence-1",
      "group-1",
    );

    expect(schedule).toMatchObject({
      id: "action-1",
      occurrenceId: "occurrence-1",
      groupId: "group-1",
    });
    expect(() =>
      createHomingMultiTargetWeakenSchedule(
        request(),
        "bob",
        undefined,
        undefined,
        " ",
      ),
    ).toThrow("group id must not be empty");
  });

  it("replaces an occurrence and consumes only its exact due turn", () => {
    const first = createHomingMultiTargetWeakenSchedule(request(), "bob");
    const replacement = createHomingMultiTargetWeakenSchedule(
      { ...request(), attemptsRemaining: 1 },
      "bob",
      first.id,
    );
    const later = createHomingMultiTargetWeakenSchedule(
      request("3:alice"),
      "cara",
      "later",
    );
    const state = enqueueHomingMultiTargetWeakenSchedules({ pending: [] }, [
      first,
      later,
    ]);

    const replaced = enqueueHomingMultiTargetWeakenSchedules(state, [
      replacement,
    ]);
    expect(replaced.pending).toEqual([replacement, later]);

    const consumption = consumeHomingMultiTargetWeakenSchedules(
      replaced,
      "2:alice",
    );
    expect(consumption.due).toEqual([replacement]);
    expect(consumption.state.pending).toEqual([later]);
  });

  it("does not break a different claimed action group", () => {
    const schedule = createHomingMultiTargetWeakenSchedule(
      request(),
      "bob",
      "action",
      "target-a",
      "group-a",
    );
    const state = { pending: [schedule] };

    expect(
      breakHomingMultiTargetWeakenSchedules(state, {
        reason: "different-target",
        occurrences: [
          {
            kind: "weaken",
            scheduleId: "action",
            occurrenceId: "target-a",
            groupId: "group-b",
          },
        ],
      }),
    ).toBe(state);
  });

  it("rejects a selected target that is not pending or has a divergent due key", () => {
    expect(() =>
      createHomingMultiTargetWeakenSchedule(request(), "dora"),
    ).toThrow("target must be pending");

    expect(() =>
      validateHomingMultiTargetWeakenScheduleState({
        pending: [
          {
            ...createHomingMultiTargetWeakenSchedule(request(), "bob"),
            dueTurnKey: "3:alice",
          },
        ],
      }),
    ).toThrow("due turn key must match request");
  });
});
