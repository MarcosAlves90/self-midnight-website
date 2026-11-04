import { describe, expect, it } from "vitest";

import type { Power } from "../../powers";
import type {
  PowerHomingMultiTargetAfflictionRequest,
  PowerHomingMultiTargetAfflictionUse,
} from "./execute-power-attack-homing-multi-target-affliction";
import {
  breakHomingMultiTargetAfflictionSchedules,
  consumeHomingMultiTargetAfflictionSchedules,
  createHomingMultiTargetAfflictionSchedule,
  enqueueHomingMultiTargetAfflictionSchedules,
  validateHomingMultiTargetAfflictionScheduleState,
} from "./homing-multi-target-affliction-schedule";

const power: Power = {
  id: "homing-affliction-power",
  name: "Laço mental teleguiado",
  effects: [
    {
      id: "aflicao",
      name: "Aflição",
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
  effectOptions: {
    aflicao: {
      aflicaoResistencia: "vontade",
      aflicaoGrau1: "tonto",
      aflicaoGrau2: "atordoado",
      aflicaoGrau3: "incapacitado",
    },
  },
};

function afflictionUse(targetId: string): PowerHomingMultiTargetAfflictionUse {
  return {
    use: {
      use: {
        power,
        actorId: "alice",
        targetId,
        rule: { effectId: "aflicao", actionType: "standard" },
        modifiers: [],
        targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
      },
      resistanceModifiers: [],
      conditionInstanceIdPrefix: `homing-${targetId}`,
    },
  };
}

function request(
  nextTurnKey = "2:alice",
): PowerHomingMultiTargetAfflictionRequest {
  return {
    uses: [afflictionUse("bob"), afflictionUse("cara")],
    attemptsRemaining: 1,
    nextTurnKey,
  };
}

describe("homing multi-target affliction schedule", () => {
  it("creates a stable occurrence for the selected target and preserves stages", () => {
    const schedule = createHomingMultiTargetAfflictionSchedule(
      request(),
      "bob",
    );

    expect(schedule).toMatchObject({
      id: "homing-multi-target-affliction:homing-affliction-power:aflicao:alice:bob",
      occurrenceId:
        "homing-multi-target-affliction:homing-affliction-power:aflicao:alice:bob@2:alice",
      targetId: "bob",
      dueTurnKey: "2:alice",
      request: request(),
    });
    expect(schedule.request.uses[0].use.conditionInstanceIdPrefix).toBe(
      "homing-bob",
    );
  });

  it("preserves an explicit action group and rejects an empty one", () => {
    const schedule = createHomingMultiTargetAfflictionSchedule(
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
      createHomingMultiTargetAfflictionSchedule(
        request(),
        "bob",
        undefined,
        undefined,
        " ",
      ),
    ).toThrow("group id must not be empty");
  });

  it("replaces an occurrence and consumes only its exact due turn", () => {
    const first = createHomingMultiTargetAfflictionSchedule(request(), "bob");
    const replacement = createHomingMultiTargetAfflictionSchedule(
      { ...request(), attemptsRemaining: 1 },
      "bob",
      first.id,
    );
    const later = createHomingMultiTargetAfflictionSchedule(
      request("3:alice"),
      "cara",
      "later",
    );
    const state = enqueueHomingMultiTargetAfflictionSchedules({ pending: [] }, [
      first,
      later,
    ]);

    const replaced = enqueueHomingMultiTargetAfflictionSchedules(state, [
      replacement,
    ]);
    expect(replaced.pending).toEqual([replacement, later]);

    const consumption = consumeHomingMultiTargetAfflictionSchedules(
      replaced,
      "2:alice",
    );
    expect(consumption.due).toEqual([replacement]);
    expect(consumption.state.pending).toEqual([later]);
  });

  it("does not break a different claimed action group", () => {
    const schedule = createHomingMultiTargetAfflictionSchedule(
      request(),
      "bob",
      "action",
      "target-a",
      "group-a",
    );
    const state = { pending: [schedule] };

    expect(
      breakHomingMultiTargetAfflictionSchedules(state, {
        reason: "countered",
        occurrences: [
          {
            kind: "affliction",
            scheduleId: "action",
            occurrenceId: "target-a",
            groupId: "group-b",
          },
        ],
      }),
    ).toBe(state);
  });

  it("keeps distinct durable occurrences with the same logical schedule id", () => {
    const first = createHomingMultiTargetAfflictionSchedule(
      request(),
      "bob",
      "shared-action",
      "shared-action@first",
    );
    const second = createHomingMultiTargetAfflictionSchedule(
      request(),
      "bob",
      "shared-action",
      "shared-action@second",
    );

    const state = enqueueHomingMultiTargetAfflictionSchedules({ pending: [] }, [
      first,
      second,
    ]);

    expect(state.pending).toEqual([first, second]);
  });

  it("rejects a selected target that is not pending or has a divergent due key", () => {
    expect(() =>
      createHomingMultiTargetAfflictionSchedule(request(), "dora"),
    ).toThrow("target must be pending");

    expect(() =>
      validateHomingMultiTargetAfflictionScheduleState({
        pending: [
          {
            ...createHomingMultiTargetAfflictionSchedule(request(), "bob"),
            dueTurnKey: "3:alice",
          },
        ],
      }),
    ).toThrow("due turn key must match request");
  });
});
