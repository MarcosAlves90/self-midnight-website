import { describe, expect, it } from "vitest";

import { resolveSavingThrow } from "../../combat-resolution";
import { applySessionEvent, createSessionState } from "../../session-state";
import type { ConditionInstance } from "../../session-state";
import {
  applyAfflictionStage,
  type AfflictionStage,
} from "./apply-affliction-stage";

const request = {
  attackerId: "villain-1",
  targetId: "hero-1",
  effectId: "affliction-1",
  save: "fortitude" as const,
  modifiers: [],
  difficulty: { label: "CD", value: 15, kind: "cd" as const },
};

function resolveSavingThrowFor(d20: number) {
  return resolveSavingThrow(request, () => d20);
}

function condition(id: string, participantId = "hero-1"): ConditionInstance {
  return {
    id,
    participantId,
    conditionId: id,
    label: id,
    components: ["action"],
  };
}

const stages: readonly AfflictionStage[] = [
  { failureDegree: 1, condition: condition("stage-1") },
  { failureDegree: 2, condition: condition("stage-2") },
  { failureDegree: 3, condition: condition("stage-3") },
];

describe("affliction stages", () => {
  it.each([
    [14, "stage-1"],
    [10, "stage-1"],
    [9, "stage-2"],
    [5, "stage-2"],
    [4, "stage-3"],
  ] as const)(
    "selects the condition for failure degree %s",
    (d20, conditionId) => {
      const result = applyAfflictionStage(
        createSessionState(),
        resolveSavingThrowFor(d20),
        stages,
      );

      expect(result.stage?.condition.id).toBe(conditionId);
      expect(result.state.participants["hero-1"].conditions).toEqual([
        condition(conditionId),
      ]);
      expect(result.changed).toBe(true);
    },
  );

  it("selects stages by threshold even when the table is unsorted", () => {
    const result = applyAfflictionStage(
      createSessionState(),
      resolveSavingThrowFor(4),
      [stages[2], stages[0], stages[1]],
    );

    expect(result.stage?.failureDegree).toBe(3);
    expect(result.event).toMatchObject({
      type: "apply-condition",
      condition: condition("stage-3"),
    });
  });

  it("does not apply a stage when the target resists or no threshold was reached", () => {
    const state = createSessionState();
    const resisted = applyAfflictionStage(
      state,
      resolveSavingThrowFor(15),
      stages,
    );
    const belowFirstStage = applyAfflictionStage(
      state,
      resolveSavingThrowFor(14),
      stages.slice(1),
    );

    expect(resisted).toMatchObject({
      state,
      stage: null,
      event: null,
      changed: false,
    });
    expect(belowFirstStage).toMatchObject({
      state,
      stage: null,
      event: null,
      changed: false,
    });
  });

  it.each([
    [
      "duplicate failure degree",
      [
        { failureDegree: 1, condition: condition("one") },
        { failureDegree: 1, condition: condition("other") },
      ],
      "affliction stage failure degrees must be unique",
    ],
    [
      "invalid failure degree",
      [{ failureDegree: 0, condition: condition("zero") }],
      "affliction stage failure degree must be a positive integer",
    ],
    [
      "condition target",
      [
        {
          failureDegree: 1,
          condition: condition("other-target", "other-hero"),
        },
      ],
      "condition participant must match saving throw target",
    ],
  ] as const)(
    "rejects %s before changing state",
    (_label, invalidStages, message) => {
      const state = createSessionState();

      expect(() =>
        applyAfflictionStage(state, resolveSavingThrowFor(10), invalidStages),
      ).toThrow(message);
      expect(state).toEqual(createSessionState());
    },
  );

  it("does not mutate the state or the stage table", () => {
    const state = createSessionState();
    const inputStages = stages.map((stage) => ({
      ...stage,
      condition: {
        ...stage.condition,
        components: [...stage.condition.components],
      },
    }));
    const before = structuredClone(inputStages);

    applyAfflictionStage(state, resolveSavingThrowFor(10), inputStages);

    expect(state).toEqual(createSessionState());
    expect(inputStages).toEqual(before);
  });

  it("replaces a lower stage from the same affliction and exposes ordered events", () => {
    const source = "power:power-1:effect:aflicao";
    const existing = {
      ...condition("existing"),
      source,
      stage: 1,
    };
    const state = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: existing,
    }).state;
    const afflictionStages = stages.map((stage) => ({
      ...stage,
      condition: { ...stage.condition, source, stage: stage.failureDegree },
    }));

    const result = applyAfflictionStage(
      state,
      resolveSavingThrowFor(9),
      afflictionStages,
    );

    expect(result.events.map((event) => event.type)).toEqual([
      "remove-condition",
      "apply-condition",
    ]);
    expect(result.state.participants["hero-1"].conditions).toEqual([
      { ...condition("stage-2"), source, stage: 2 },
    ]);
  });

  it("does not downgrade an existing higher stage", () => {
    const source = "power:power-1:effect:aflicao";
    const existing = {
      ...condition("existing"),
      source,
      stage: 2,
    };
    const state = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: existing,
    }).state;
    const afflictionStages = stages.map((stage) => ({
      ...stage,
      condition: { ...stage.condition, source, stage: stage.failureDegree },
    }));

    const result = applyAfflictionStage(
      state,
      resolveSavingThrowFor(14),
      afflictionStages,
    );

    expect(result).toMatchObject({
      state,
      changed: false,
      event: null,
      events: [],
    });
  });

  it("adds the current failure degree to the existing stage when cumulative", () => {
    const source = "power:power-1:effect:aflicao";
    const existing = {
      ...condition("existing"),
      source,
      stage: 1,
    };
    const state = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: existing,
    }).state;
    const afflictionStages = stages.map((stage) => ({
      ...stage,
      condition: { ...stage.condition, source, stage: stage.failureDegree },
    }));

    const result = applyAfflictionStage(
      state,
      resolveSavingThrowFor(14),
      afflictionStages,
      { cumulative: true },
    );

    expect(result.stage?.failureDegree).toBe(2);
    expect(result.events.map((event) => event.type)).toEqual([
      "remove-condition",
      "apply-condition",
    ]);
    expect(result.state.participants["hero-1"].conditions).toEqual([
      { ...condition("stage-2"), source, stage: 2 },
    ]);
  });

  it("does not duplicate an affliction after the cumulative maximum", () => {
    const source = "power:power-1:effect:aflicao";
    const existing = {
      ...condition("existing"),
      source,
      stage: 3,
    };
    const state = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: existing,
    }).state;
    const afflictionStages = stages.map((stage) => ({
      ...stage,
      condition: { ...stage.condition, source, stage: stage.failureDegree },
    }));

    const result = applyAfflictionStage(
      state,
      resolveSavingThrowFor(5),
      afflictionStages,
      { cumulative: true },
    );

    expect(result).toMatchObject({
      state,
      stage: { failureDegree: 3 },
      changed: false,
      events: [],
    });
  });

  it("applies every configured additional condition in stage order", () => {
    const additional = {
      ...condition("stage-1-extra"),
      source: "power:power-1:effect:aflicao",
      stage: 1,
    };
    const afflictionStages = stages.map((stage) => ({
      ...stage,
      condition: {
        ...stage.condition,
        source: "power:power-1:effect:aflicao",
        stage: stage.failureDegree,
      },
      ...(stage.failureDegree === 1
        ? { additionalConditions: [additional] }
        : {}),
    }));

    const result = applyAfflictionStage(
      createSessionState(),
      resolveSavingThrowFor(14),
      afflictionStages,
    );

    expect(result.events.map((event) => event.type)).toEqual([
      "apply-condition",
      "apply-condition",
    ]);
    expect(result.state.participants["hero-1"].conditions).toEqual([
      expect.objectContaining({ id: "stage-1" }),
      expect.objectContaining({ id: "stage-1-extra" }),
    ]);
  });

  it("counts a repeated stage once for cumulative semantics when it has extra conditions", () => {
    const source = "power:power-1:effect:aflicao";
    const existing = [
      { ...condition("existing"), source, stage: 1 },
      { ...condition("existing-extra"), source, stage: 1 },
    ];
    let state = createSessionState();
    for (const current of existing) {
      state = applySessionEvent(state, {
        type: "apply-condition",
        condition: current,
      }).state;
    }
    const afflictionStages = stages.map((stage) => ({
      ...stage,
      condition: { ...stage.condition, source, stage: stage.failureDegree },
    }));

    const result = applyAfflictionStage(
      state,
      resolveSavingThrowFor(14),
      afflictionStages,
      { cumulative: true },
    );

    expect(result.stage?.failureDegree).toBe(2);
  });
});
