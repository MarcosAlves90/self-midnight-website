import { describe, expect, it } from "vitest";

import type { Power } from "../../powers";
import type { AfflictionRecoverySaveRequest } from "./execute-power-saving-affliction";
import {
  createAfflictionRecoverySchedule,
  enqueueAfflictionRecoverySchedules,
  getAfflictionRecoverySchedulesForTarget,
  removeAfflictionRecoverySchedules,
} from "./affliction-recovery-schedule";

const power: Power = {
  id: "recovery-power",
  name: "Laço recuperável",
  rank: 5,
  descriptors: ["mental"],
  modifiers: [],
  effects: [
    {
      id: "aflicao",
      name: "Aflição",
      baseCost: 1,
      description: "Condição",
      category: "ataque",
      action: "padrao",
      range: "distancia",
      duration: "instantaneo",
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

function request(
  overrides: Partial<AfflictionRecoverySaveRequest> = {},
): AfflictionRecoverySaveRequest {
  return {
    power,
    actorId: "bob",
    targetId: "alice",
    effectId: "aflicao",
    modifiers: [],
    ...overrides,
  };
}

describe("affliction recovery schedule", () => {
  it("uses the affliction source identity so repeated applications replace one recurring recovery", () => {
    const first = createAfflictionRecoverySchedule(request());
    const repeated = createAfflictionRecoverySchedule(request());

    expect(first.id).toBe(
      "affliction-recovery:recovery-power:aflicao:bob:alice",
    );

    const queued = enqueueAfflictionRecoverySchedules({ pending: [] }, [
      first,
      repeated,
    ]);
    expect(queued.pending).toEqual([repeated]);
  });

  it("selects only recoveries belonging to the participant whose turn is ending", () => {
    const alice = createAfflictionRecoverySchedule(request());
    const cara = createAfflictionRecoverySchedule(
      request({ targetId: "cara" }),
    );
    const state = { pending: [alice, cara] };

    expect(getAfflictionRecoverySchedulesForTarget(state, "alice")).toEqual([
      alice,
    ]);
    expect(getAfflictionRecoverySchedulesForTarget(state, "bob")).toEqual([]);
  });

  it("removes only schedules whose affliction ended", () => {
    const alice = createAfflictionRecoverySchedule(request());
    const cara = createAfflictionRecoverySchedule(
      request({ targetId: "cara" }),
    );

    const next = removeAfflictionRecoverySchedules(
      { pending: [alice, cara] },
      [alice.id],
    );

    expect(next.pending).toEqual([cara]);
  });
});
