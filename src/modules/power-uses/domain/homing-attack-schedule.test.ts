import { describe, expect, it } from "vitest";

import type { Power } from "../../powers";
import type { PowerHomingAttackRequest } from "./execute-power-attack";
import {
  consumeHomingAttackSchedules,
  createHomingAttackSchedule,
  enqueueHomingAttackSchedules,
  validateHomingAttackScheduleState,
} from "./homing-attack-schedule";

const power: Power = {
  id: "homing-power",
  name: "Rajada teleguiada",
  effects: [
    {
      id: "rajada",
      name: "Rajada",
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

function request(nextTurnKey = "2:alice"): PowerHomingAttackRequest {
  return {
    use: {
      power,
      actorId: "alice",
      targetId: "bob",
      rule: { effectId: "rajada", actionType: "standard" },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
    },
    attemptsRemaining: 1,
    nextTurnKey,
  };
}

describe("homing attack schedule", () => {
  it("creates a stable occurrence for the next Homing turn", () => {
    const schedule = createHomingAttackSchedule(request());

    expect(schedule).toMatchObject({
      id: "homing:homing-power:rajada:alice:bob",
      occurrenceId: "homing:homing-power:rajada:alice:bob@2:alice",
      dueTurnKey: "2:alice",
      request: request(),
    });
  });

  it("replaces an occurrence and consumes only schedules due now", () => {
    const first = createHomingAttackSchedule(request("2:alice"));
    const replacement = createHomingAttackSchedule(
      {
        ...request("2:alice"),
        use: {
          ...request("2:alice").use,
          targetDefense: { label: "Esquiva", value: 11, kind: "defesa" },
        },
      },
      first.id,
    );
    const later = createHomingAttackSchedule(request("3:alice"), "later");
    const state = enqueueHomingAttackSchedules({ pending: [] }, [first, later]);

    const replaced = enqueueHomingAttackSchedules(state, [replacement]);
    expect(replaced.pending).toEqual([replacement, later]);

    const consumption = consumeHomingAttackSchedules(replaced, "2:alice");
    expect(consumption.due).toEqual([replacement]);
    expect(consumption.state.pending).toEqual([later]);
  });

  it("keeps equal logical actions from different turns as separate occurrences", () => {
    const first = createHomingAttackSchedule(request("2:alice"), "same-action");
    const later = createHomingAttackSchedule(request("3:alice"), "same-action");

    const state = enqueueHomingAttackSchedules({ pending: [] }, [first, later]);

    expect(state.pending).toEqual([first, later]);
    expect(first.occurrenceId).toBe("same-action@2:alice");
    expect(later.occurrenceId).toBe("same-action@3:alice");
  });

  it("rejects a schedule whose due turn diverges from the request", () => {
    expect(() =>
      createHomingAttackSchedule({ ...request(), nextTurnKey: "3:alice" }),
    ).not.toThrow();

    expect(() =>
      validateHomingAttackScheduleState({
        pending: [
          {
            ...createHomingAttackSchedule(request()),
            dueTurnKey: "3:alice",
          },
        ],
      }),
    ).toThrow("due turn key must match request");
  });
});
