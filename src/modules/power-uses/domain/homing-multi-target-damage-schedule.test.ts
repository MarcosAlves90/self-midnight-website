import { describe, expect, it } from "vitest";

import type { Power } from "../../powers";
import type { PowerHomingMultiTargetDamageResistanceRequest } from "./execute-power-attack-homing-multi-target-damage";
import {
  consumeHomingMultiTargetDamageSchedules,
  createHomingMultiTargetDamageSchedule,
  breakHomingMultiTargetDamageSchedules,
  enqueueHomingMultiTargetDamageSchedules,
  validateHomingMultiTargetDamageScheduleState,
} from "./homing-multi-target-damage-schedule";

const power: Power = {
  id: "homing-damage-power",
  name: "Rajada teleguiada",
  effects: [
    {
      id: "dano",
      name: "Dano",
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

function request(
  nextTurnKey = "2:alice",
): PowerHomingMultiTargetDamageResistanceRequest {
  return {
    uses: [
      {
        use: {
          use: {
            power,
            actorId: "alice",
            targetId: "bob",
            rule: { effectId: "dano", actionType: "standard" },
            modifiers: [],
            targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
          },
          resistanceModifiers: [],
        },
      },
    ],
    attemptsRemaining: 1,
    nextTurnKey,
  };
}

describe("homing multi-target damage schedule", () => {
  it("creates a stable occurrence for the selected target", () => {
    const schedule = createHomingMultiTargetDamageSchedule(request(), "bob");

    expect(schedule).toMatchObject({
      id: "homing-multi-target-damage:homing-damage-power:dano:alice:bob",
      occurrenceId:
        "homing-multi-target-damage:homing-damage-power:dano:alice:bob@2:alice",
      targetId: "bob",
      dueTurnKey: "2:alice",
      request: request(),
    });
  });

  it("preserves an explicit action group and rejects an empty one", () => {
    const schedule = createHomingMultiTargetDamageSchedule(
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
      createHomingMultiTargetDamageSchedule(
        request(),
        "bob",
        undefined,
        undefined,
        " ",
      ),
    ).toThrow("group id must not be empty");
  });

  it("replaces an occurrence and consumes only its exact due turn", () => {
    const first = createHomingMultiTargetDamageSchedule(request(), "bob");
    const replacement = createHomingMultiTargetDamageSchedule(
      { ...request(), attemptsRemaining: 1 },
      "bob",
      first.id,
    );
    const later = createHomingMultiTargetDamageSchedule(
      request("3:alice"),
      "bob",
      "later",
    );
    const state = enqueueHomingMultiTargetDamageSchedules({ pending: [] }, [
      first,
      later,
    ]);

    const replaced = enqueueHomingMultiTargetDamageSchedules(state, [
      replacement,
    ]);
    expect(replaced.pending).toEqual([replacement, later]);

    const consumption = consumeHomingMultiTargetDamageSchedules(
      replaced,
      "2:alice",
    );
    expect(consumption.due).toEqual([replacement]);
    expect(consumption.state.pending).toEqual([later]);
  });

  it("breaks only the explicitly claimed action group", () => {
    const schedule = createHomingMultiTargetDamageSchedule(
      request(),
      "bob",
      "action",
      "target-a",
      "group-a",
    );
    const state = { pending: [schedule] };

    expect(
      breakHomingMultiTargetDamageSchedules(state, {
        reason: "concealment",
        occurrences: [
          {
            kind: "damage",
            scheduleId: "action",
            occurrenceId: "target-a",
            groupId: "group-b",
          },
        ],
      }),
    ).toBe(state);
    expect(
      breakHomingMultiTargetDamageSchedules(state, {
        reason: "concealment",
        occurrences: [
          {
            kind: "damage",
            scheduleId: "action",
            occurrenceId: "target-a",
            groupId: "group-a",
          },
        ],
      }).pending,
    ).toEqual([]);
  });

  it("rejects a selected target that is not pending in the request", () => {
    expect(() =>
      createHomingMultiTargetDamageSchedule(request(), "cara"),
    ).toThrow("target must be pending");

    expect(() =>
      validateHomingMultiTargetDamageScheduleState({
        pending: [
          {
            ...createHomingMultiTargetDamageSchedule(request(), "bob"),
            dueTurnKey: "3:alice",
          },
        ],
      }),
    ).toThrow("due turn key must match request");
  });
});
