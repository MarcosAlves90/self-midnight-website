import { describe, expect, it } from "vitest";

import {
  advanceConditionDurations,
  applySessionEvent,
  createSessionState,
} from "./session-state";
import type {
  ConditionInstance,
  ExtraEffortBenefit,
  HeroPointPurpose,
  SessionEvent,
  SessionState,
} from "./types";

const condition: ConditionInstance = {
  id: "condition-instance-1",
  participantId: "hero-1",
  conditionId: "stunned",
  label: "Atordoado",
  components: ["action", "defense"],
  source: "power-1",
  duration: { kind: "rounds", remaining: 3 },
  stage: 2,
};

describe("session state", () => {
  it("creates an empty state without participants", () => {
    expect(createSessionState()).toEqual({ participants: {} });
  });

  it("gives a new participant one hero point and empty extra effort state", () => {
    const result = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    });

    expect(result.state.participants["hero-1"]).toEqual({
      conditions: [],
      damage: 1,
      fatigue: 0,
      heroPoints: 1,
      extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
    });
  });

  it("grants and spends hero points for a valid purpose", () => {
    const initial = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;

    const granted = applySessionEvent(initial, {
      type: "grant-hero-point",
      participantId: "hero-1",
      source: "complication",
    });
    const spent = applySessionEvent(granted.state, {
      type: "spend-hero-point",
      participantId: "hero-1",
      purpose: "reroll",
    });

    expect(granted.state.participants["hero-1"].heroPoints).toBe(2);
    expect(spent.state.participants["hero-1"].heroPoints).toBe(1);
  });

  it("rejects spending a hero point when the balance is empty", () => {
    const initial = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;
    const spent = applySessionEvent(initial, {
      type: "spend-hero-point",
      participantId: "hero-1",
      purpose: "inspiration",
    }).state;

    expect(() =>
      applySessionEvent(spent, {
        type: "spend-hero-point",
        participantId: "hero-1",
        purpose: "recovery",
      }),
    ).toThrow("hero points balance is empty");
  });

  it("allows extra effort once per turn and creates pending fatigue", () => {
    const initial = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;
    const first = applySessionEvent(initial, {
      type: "use-extra-effort",
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      benefit: "power-stunt",
    });

    expect(first.state.participants["hero-1"].extraEffort).toEqual({
      usedTurnKey: "round-1:hero-1",
      pendingFatigue: 1,
    });

    expect(() =>
      applySessionEvent(first.state, {
        type: "use-extra-effort",
        participantId: "hero-1",
        turnKey: "round-1:hero-1",
        benefit: "action",
      }),
    ).toThrow("extra effort already used this turn");

    const nextTurn = applySessionEvent(first.state, {
      type: "use-extra-effort",
      participantId: "hero-1",
      turnKey: "round-2:hero-1",
      benefit: "action",
    });
    expect(nextTurn.state.participants["hero-1"].extraEffort).toEqual({
      usedTurnKey: "round-2:hero-1",
      pendingFatigue: 2,
    });
  });

  it("applies pending extra effort fatigue once", () => {
    const initial = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;
    const used = applySessionEvent(initial, {
      type: "use-extra-effort",
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      benefit: "save",
    });
    const applied = applySessionEvent(used.state, {
      type: "apply-extra-effort-fatigue",
      participantId: "hero-1",
    });
    const repeated = applySessionEvent(applied.state, {
      type: "apply-extra-effort-fatigue",
      participantId: "hero-1",
    });

    expect(applied).toEqual({
      changed: true,
      state: {
        participants: {
          "hero-1": {
            conditions: [],
            damage: 1,
            fatigue: 1,
            heroPoints: 1,
            extraEffort: {
              usedTurnKey: "round-1:hero-1",
              pendingFatigue: 0,
            },
          },
        },
      },
    });
    expect(repeated.changed).toBe(false);
    expect(repeated.state).toBe(applied.state);
  });

  it("rejects invalid resource event values and missing participants", () => {
    const initial = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;
    const invalidPurpose = "invalid-purpose" as HeroPointPurpose;
    const invalidBenefit = "invalid-benefit" as ExtraEffortBenefit;

    expect(() =>
      applySessionEvent(initial, {
        type: "grant-hero-point",
        participantId: "hero-1",
        source: "attack" as "complication",
      }),
    ).toThrow("hero point source is invalid");
    expect(() =>
      applySessionEvent(initial, {
        type: "spend-hero-point",
        participantId: "hero-1",
        purpose: invalidPurpose,
      }),
    ).toThrow("hero point purpose is invalid");
    expect(() =>
      applySessionEvent(initial, {
        type: "spend-hero-point",
        participantId: "missing",
        purpose: "reroll",
      }),
    ).toThrow("participant must exist");
    expect(() =>
      applySessionEvent(initial, {
        type: "use-extra-effort",
        participantId: "hero-1",
        turnKey: "   ",
        benefit: "action",
      }),
    ).toThrow("turn key must not be empty");
    expect(() =>
      applySessionEvent(initial, {
        type: "use-extra-effort",
        participantId: "hero-1",
        turnKey: "round-1:hero-1",
        benefit: invalidBenefit,
      }),
    ).toThrow("extra effort benefit is invalid");
    expect(() =>
      applySessionEvent(initial, {
        type: "use-extra-effort",
        participantId: "missing",
        turnKey: "round-1:missing",
        benefit: "action",
      }),
    ).toThrow("participant must exist");
    expect(() =>
      applySessionEvent(initial, {
        type: "apply-extra-effort-fatigue",
        participantId: "missing",
      }),
    ).toThrow("participant must exist");
  });

  it("handles special participant ids without reading object prototypes", () => {
    const initial = createSessionState();

    const recorded = applySessionEvent(initial, {
      type: "record-damage",
      participantId: "__proto__",
      amount: 1,
    });
    const granted = applySessionEvent(recorded.state, {
      type: "grant-hero-point",
      participantId: "constructor",
      source: "complication",
    });

    expect(recorded.state.participants["__proto__"].damage).toBe(1);
    expect(granted.state.participants["constructor"].heroPoints).toBe(2);
  });

  it("rejects extra effort state fields inherited from a prototype", () => {
    const inherited = Object.create({ usedTurnKey: "round-1:hero-1" });
    inherited.pendingFatigue = 0;
    const state = {
      participants: {
        "hero-1": {
          conditions: [],
          damage: 0,
          fatigue: 0,
          heroPoints: 1,
          extraEffort: inherited,
        },
      },
    } as unknown as SessionState;

    expect(() =>
      applySessionEvent(state, {
        type: "record-damage",
        participantId: "hero-1",
        amount: 1,
      }),
    ).toThrow("extra effort fields must be own properties");
  });

  it("normalizes omitted legacy resource fields without masking corruption", () => {
    const legacyState = {
      participants: {
        "hero-1": {
          conditions: [condition],
          damage: 2,
          fatigue: 3,
        },
      },
    } as unknown as SessionState;

    const migrated = applySessionEvent(legacyState, {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    });

    expect(migrated.state.participants["hero-1"]).toEqual({
      conditions: [condition],
      damage: 3,
      fatigue: 3,
      heroPoints: 1,
      extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
    });

    expect(() =>
      applySessionEvent(
        {
          participants: {
            "hero-1": {
              conditions: [],
              damage: 0,
              fatigue: 0,
              heroPoints: -1,
            },
          },
        } as unknown as SessionState,
        {
          type: "record-damage",
          participantId: "hero-1",
          amount: 1,
        },
      ),
    ).toThrow("hero points must be a non-negative integer");

    expect(() =>
      applySessionEvent(
        {
          participants: {
            "hero-1": {
              conditions: [],
              damage: 0,
              fatigue: 0,
              heroPoints: 1,
              extraEffort: { usedTurnKey: "round-1", pendingFatigue: -1 },
            },
          },
        } as SessionState,
        {
          type: "record-damage",
          participantId: "hero-1",
          amount: 1,
        },
      ),
    ).toThrow("pending fatigue must be a non-negative integer");
  });

  it("does not mutate resource events, state, or nested participant data", () => {
    const initial = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;
    const event: SessionEvent = {
      type: "use-extra-effort",
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      benefit: "bonus",
    };
    const result = applySessionEvent(initial, event);

    expect(initial.participants["hero-1"]).toEqual({
      conditions: [],
      damage: 1,
      fatigue: 0,
      heroPoints: 1,
      extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
    });
    expect(event).toEqual({
      type: "use-extra-effort",
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      benefit: "bonus",
    });
    expect(result.state).not.toBe(initial);
    expect(result.state.participants["hero-1"]).not.toBe(
      initial.participants["hero-1"],
    );
    expect(result.state.participants["hero-1"].extraEffort).not.toBe(
      initial.participants["hero-1"].extraEffort,
    );
  });

  it("applies a condition while preserving its origin and details", () => {
    const initial = createSessionState();
    const event: SessionEvent = { type: "apply-condition", condition };

    const result = applySessionEvent(initial, event);

    expect(result).toEqual({
      changed: true,
      state: {
        participants: {
          "hero-1": {
            conditions: [condition],
            damage: 0,
            fatigue: 0,
            heroPoints: 1,
            extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
          },
        },
      },
    });
    expect(initial).toEqual({ participants: {} });
  });

  it("allows two instances of the same condition to coexist", () => {
    const first = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition,
    });
    const secondCondition: ConditionInstance = {
      ...condition,
      id: "condition-instance-2",
      source: "power-2",
      stage: 1,
    };

    const result = applySessionEvent(first.state, {
      type: "apply-condition",
      condition: secondCondition,
    });

    expect(result.state.participants["hero-1"].conditions).toEqual([
      condition,
      secondCondition,
    ]);
  });

  it("rejects a duplicate condition instance id", () => {
    const applied = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition,
    });

    expect(() =>
      applySessionEvent(applied.state, {
        type: "apply-condition",
        condition: { ...condition, label: "Outra condição" },
      }),
    ).toThrow("condition instance id must be unique");
  });

  it("rejects a condition instance id reused by another participant", () => {
    const applied = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition,
    });

    expect(() =>
      applySessionEvent(applied.state, {
        type: "apply-condition",
        condition: { ...condition, participantId: "hero-2" },
      }),
    ).toThrow("condition instance id must be unique");
  });

  it("removes an existing condition instance", () => {
    const applied = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition,
    });

    const result = applySessionEvent(applied.state, {
      type: "remove-condition",
      participantId: "hero-1",
      conditionInstanceId: condition.id,
    });

    expect(result.changed).toBe(true);
    expect(result.state.participants["hero-1"].conditions).toEqual([]);
  });

  it("makes removing a missing condition idempotent", () => {
    const initial = createSessionState();

    const result = applySessionEvent(initial, {
      type: "remove-condition",
      participantId: "hero-1",
      conditionInstanceId: "missing-condition",
    });

    expect(result.changed).toBe(false);
    expect(result.state).toBe(initial);
  });

  it("creates a participant and accumulates damage and fatigue", () => {
    const withDamage = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 2,
      source: "attack-1",
    });
    const withFatigue = applySessionEvent(withDamage.state, {
      type: "record-fatigue",
      participantId: "hero-1",
      amount: 1,
      source: "power-1",
    });
    const result = applySessionEvent(withFatigue.state, {
      type: "record-damage",
      participantId: "hero-1",
      amount: 3,
    });

    expect(result.state.participants["hero-1"]).toEqual({
      conditions: [],
      damage: 5,
      fatigue: 1,
      heroPoints: 1,
      extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
    });
  });

  it.each([
    ["condition instance id", { ...condition, id: "" }],
    ["participant id", { ...condition, participantId: "   " }],
    ["condition id", { ...condition, conditionId: "" }],
  ])("rejects an empty %s", (_field, invalidCondition) => {
    expect(() =>
      applySessionEvent(createSessionState(), {
        type: "apply-condition",
        condition: invalidCondition,
      }),
    ).toThrow("condition identifiers must not be empty");
  });

  it.each([[[]], [["action", "   "]]])(
    "rejects invalid condition components",
    (components) => {
      expect(() =>
        applySessionEvent(createSessionState(), {
          type: "apply-condition",
          condition: { ...condition, components },
        }),
      ).toThrow("condition components must contain non-empty values");
    },
  );

  it.each([
    ["zero", 0],
    ["fractional", 1.5],
  ])("rejects a %s condition stage", (_description, stage) => {
    expect(() =>
      applySessionEvent(createSessionState(), {
        type: "apply-condition",
        condition: { ...condition, stage },
      }),
    ).toThrow("condition stage must be a positive integer");
  });

  it.each([
    ["negative", -1],
    ["fractional", 1.5],
  ])("rejects a %s rounds duration", (_description, remaining) => {
    expect(() =>
      applySessionEvent(createSessionState(), {
        type: "apply-condition",
        condition: {
          ...condition,
          duration: { kind: "rounds", remaining },
        },
      }),
    ).toThrow("condition duration remaining must be a non-negative integer");
  });

  it("rejects malformed runtime condition text and duration values", () => {
    expect(() =>
      applySessionEvent(createSessionState(), {
        type: "apply-condition",
        condition: {
          ...condition,
          label: null,
        } as unknown as ConditionInstance,
      }),
    ).toThrow("condition label must be a non-empty string");

    expect(() =>
      applySessionEvent(createSessionState(), {
        type: "apply-condition",
        condition: {
          ...condition,
          source: 42,
        } as unknown as ConditionInstance,
      }),
    ).toThrow("condition source must be a non-empty string");

    expect(() =>
      applySessionEvent(createSessionState(), {
        type: "apply-condition",
        condition: {
          ...condition,
          duration: null,
        } as unknown as ConditionInstance,
      }),
    ).toThrow("condition duration must be an object");
  });

  it("rejects an unknown runtime event type", () => {
    expect(() =>
      applySessionEvent(createSessionState(), {
        type: "unknown-event",
      } as unknown as SessionEvent),
    ).toThrow("session event type is invalid");
  });

  const invalidConsequenceAmounts: ReadonlyArray<
    ["record-damage" | "record-fatigue", number]
  > = [
    ["record-damage", 0],
    ["record-damage", -1],
    ["record-damage", 1.5],
    ["record-fatigue", 0],
    ["record-fatigue", -1],
    ["record-fatigue", 1.5],
  ];

  it.each(invalidConsequenceAmounts)(
    "rejects invalid %s amounts",
    (type, amount) => {
      expect(() =>
        applySessionEvent(createSessionState(), {
          type,
          participantId: "hero-1",
          amount,
        }),
      ).toThrow("consequence amount must be a positive integer");
    },
  );

  it("does not mutate the input state, event, or nested condition data", () => {
    const initial = createSessionState();
    const event: SessionEvent = {
      type: "apply-condition",
      condition: {
        ...condition,
        components: [...condition.components],
      },
    };

    const applied = applySessionEvent(initial, event);
    const recorded = applySessionEvent(applied.state, {
      type: "record-damage",
      participantId: "hero-1",
      amount: 2,
    });
    const removed = applySessionEvent(recorded.state, {
      type: "remove-condition",
      participantId: "hero-1",
      conditionInstanceId: condition.id,
    });

    expect(initial).toEqual({ participants: {} });
    expect(event).toEqual({
      type: "apply-condition",
      condition: {
        ...condition,
        components: [...condition.components],
      },
    });
    expect(applied.state.participants["hero-1"]).toEqual({
      conditions: [condition],
      damage: 0,
      fatigue: 0,
      heroPoints: 1,
      extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
    });
    expect(removed.state.participants["hero-1"]).toEqual({
      conditions: [],
      damage: 2,
      fatigue: 0,
      heroPoints: 1,
      extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
    });
    expect(applied.state.participants["hero-1"].conditions[0]).not.toBe(
      event.condition,
    );
    expect(
      applied.state.participants["hero-1"].conditions[0].components,
    ).not.toBe(event.condition.components);
  });

  it("reduces a three-round condition to two rounds without mutating the state", () => {
    const initial = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition,
    }).state;

    const advanced = advanceConditionDurations(initial);

    expect(advanced).toEqual({
      participants: {
        "hero-1": {
          conditions: [
            {
              ...condition,
              duration: { kind: "rounds", remaining: 2 },
            },
          ],
          damage: 0,
          fatigue: 0,
          heroPoints: 1,
          extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
        },
      },
    });
    expect(initial).toEqual({
      participants: {
        "hero-1": {
          conditions: [condition],
          damage: 0,
          fatigue: 0,
          heroPoints: 1,
          extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
        },
      },
    });
  });

  it("removes a condition with one round remaining", () => {
    const initial = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        ...condition,
        duration: { kind: "rounds", remaining: 1 },
      },
    }).state;

    const advanced = advanceConditionDurations(initial);

    expect(advanced).toEqual({
      participants: {
        "hero-1": {
          conditions: [],
          damage: 0,
          fatigue: 0,
          heroPoints: 1,
          extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
        },
      },
    });
  });

  it.each([
    ["scene", { kind: "scene" }],
    ["until recovery", { kind: "until-recovery" }],
    ["permanent", { kind: "permanent" }],
  ] as const)("keeps a %s condition unchanged", (_description, duration) => {
    const initial = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: { ...condition, duration },
    }).state;

    const advanced = advanceConditionDurations(initial);

    expect(advanced).toEqual(initial);
  });
});
