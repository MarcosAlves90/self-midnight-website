import { describe, expect, it, vi } from "vitest";
import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import { createSessionState, applySessionEvent } from "../../session-state";
import type { Effect, ModifierInstance, Power } from "../../powers";
import { executePowerSavingThrowWithAfflictionArea } from "./execute-power-saving-affliction-area";

const afflictionEffect: Effect = {
  id: "aflicao",
  name: "Aflição",
  baseCost: 1,
  description: "Impõe condições.",
  category: "controle",
  action: "padrao",
  range: "percepcao",
  duration: "instantaneo",
};

function areaModifier(): ModifierInstance {
  return {
    id: "area-1",
    modifierId: "area",
    modifier: {
      id: "area",
      name: "Área",
      type: "extra",
      costPerRank: 1,
      description: "",
      appliesTo: ["aflicao"],
    },
    appliesTo: ["aflicao"],
    options: {
      areaShape: "burst",
      perceptionSense: "visual",
      perceptionBlockMode: "concealment",
    },
  };
}

function power(): Power {
  return {
    id: "area-affliction",
    name: "Pulso de Aflição",
    rank: 5,
    descriptors: ["mental"],
    modifiers: [areaModifier()],
    effects: [afflictionEffect],
  };
}

function encounter() {
  let state = createEncounterState("encounter");
  for (const [id, initiative] of [
    ["actor", 30],
    ["target-one", 20],
    ["target-two", 10],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id, label: id, initiative, characterId: `char-${id}` },
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function session() {
  let state = createSessionState();
  for (const id of ["actor", "target-one", "target-two"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return state;
}

function request(overrides: Record<string, unknown> = {}) {
  return {
    power: power(),
    actorId: "actor",
    rule: { effectId: "aflicao", actionType: "standard" as const },
    modifiers: [],
    targets: [
      {
        targetId: "target-one",
        selected: true,
        conditionInstanceIdPrefix: "area-target-one",
      },
      {
        targetId: "target-two",
        selected: true,
        conditionInstanceIdPrefix: "area-target-two",
      },
      {
        targetId: "actor",
        selected: false,
        conditionInstanceIdPrefix: "area-actor",
      },
    ],
    ...overrides,
  };
}

describe("power Affliction Area Perception engine", () => {
  it("consumes one standard action and resolves one normal save per selected target", () => {
    const roll = vi
      .fn<() => number>()
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(14);

    const result = executePowerSavingThrowWithAfflictionArea(
      encounter(),
      session(),
      request(),
      roll,
    );

    expect(roll).toHaveBeenCalledTimes(2);
    expect(result.encounter.actionsByParticipant.actor?.standard).toBe(0);
    expect(result.action).toMatchObject({
      type: "spend-action",
      participantId: "actor",
      actionType: "standard",
    });
    expect(result.targets.map((target) => target.kind)).toEqual([
      "resolved",
      "resolved",
      "not-selected",
    ]);
    expect(result.targets[0]?.resistance?.outcome).toBe("resisted");
    expect(result.targets[1]?.resistance?.outcome).toBe("failed");
    expect(result.targets[1]?.application?.stage?.failureDegree).toBe(1);
    expect(result.targets[2]?.resistance).toBeNull();
  });

  it("only applies the worst stage to a minion who actually fails cumulative Area Affliction", () => {
    const cumulativeAffliction = {
  id: "cumulative-affliction-test",
  modifierId: "cumulativo",
  modifier: { id: "cumulativo", name: "Cumulative", type: "extra" as const, costPerRank: 1, description: "" },
};
    const base = power();
    const board = { ...encounter(), minionParticipantIds: ["target-one", "target-two"] };
    const result = executePowerSavingThrowWithAfflictionArea(board, session(),
      request({ power: { ...base, modifiers: [...base.modifiers, cumulativeAffliction] } }),
      vi.fn().mockReturnValueOnce(14).mockReturnValueOnce(15));
    expect(result.targets[0]?.resistance?.check.total).toBe(14);
    expect(result.targets[0]?.application?.stage?.failureDegree).toBe(3);
    expect(result.targets[1]?.resistance?.outcome).toBe("resisted");
    expect(result.targets[1]?.application?.events).toEqual([]);
  });

  it("rejects malformed target data before rolling or consuming the action", () => {
    const roll = vi.fn(() => 20);

    expect(() =>
      executePowerSavingThrowWithAfflictionArea(
        encounter(),
        session(),
        request({
          targets: [
            {
              targetId: "target-one",
              selected: true,
              conditionInstanceIdPrefix: "",
            },
          ],
        }),
        roll,
      ),
    ).toThrow(/condition instance id prefix/i);

    expect(roll).not.toHaveBeenCalled();
  });
});
