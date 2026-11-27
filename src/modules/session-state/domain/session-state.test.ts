import { describe, expect, it } from "vitest";

import {
  advanceConditionDurations,
  advanceSessionDurations,
  advanceSessionTurnDurations,
  applySessionEvent,
  collectTemporaryModifiers,
  consumeTemporaryModifiersForCheck,
  createSessionState,
  endSessionScene,
  getSessionParticipantKind,
  recoverSessionFatigue,
  recoverSessionState,
} from "./session-state";
import type {
  ConditionInstance,
  ExtraEffortBenefit,
  HeroPointPurpose,
  SessionEvent,
  SessionState,
  SessionParticipantKind,
  TemporaryModifier,
  WeakenedTrait,
} from "./types";
import type { CheckKind } from "../../check-resolution/domain/types";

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

  it("registers an object participant without losing existing state", () => {
    const existing = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        ...condition,
        id: "object-damage-1",
        participantId: "object-1",
      },
    }).state;

    const result = applySessionEvent(existing, {
      type: "register-participant",
      participantId: "object-1",
      kind: "object",
    });

    expect(result.changed).toBe(true);
    expect(result.state.participants["object-1"]).toMatchObject({
      kind: "object",
      conditions: [expect.objectContaining({ id: "object-damage-1" })],
    });
    expect(getSessionParticipantKind(result.state, "object-1")).toBe("object");
    expect(getSessionParticipantKind(createSessionState(), "legacy-1")).toBe(
      "character",
    );
  });

  it("makes repeated participant registration idempotent and rejects a kind change", () => {
    const first = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "object-1",
      kind: "object",
    });
    const repeated = applySessionEvent(first.state, {
      type: "register-participant",
      participantId: "object-1",
      kind: "object",
    });

    expect(repeated).toEqual({ state: first.state, changed: false });
    expect(() =>
      applySessionEvent(first.state, {
        type: "register-participant",
        participantId: "object-1",
        kind: "character",
      }),
    ).toThrow("participant kind cannot change");
  });

  it("suspends weakened-trait recovery while Progressive is active", () => {
    const weakenedTrait: WeakenedTrait = {
      id: "progressive-weaken-1",
      participantId: "hero-1",
      traitId: "forca",
      points: 3,
      maximum: 5,
      progressive: true,
    };
    const active = applySessionEvent(createSessionState(), {
      type: "apply-weakened-trait",
      weakenedTrait,
    }).state;

    const during = advanceSessionTurnDurations(active, "hero-1");
    expect(during.participants["hero-1"].weakenedTraits).toEqual([
      weakenedTrait,
    ]);

    const { progressive: _progressive, ...stoppedTrait } = weakenedTrait;
    const stopped = applySessionEvent(during, {
      type: "apply-weakened-trait",
      weakenedTrait: stoppedTrait,
    }).state;
    const recovered = advanceSessionTurnDurations(stopped, "hero-1");
    expect(recovered.participants["hero-1"].weakenedTraits).toEqual([
      { ...stoppedTrait, points: 2 },
    ]);
  });

  it.each(["", "invalid"])(
    "rejects an invalid participant kind: %s",
    (kind) => {
      expect(() =>
        applySessionEvent(createSessionState(), {
          type: "register-participant",
          participantId: "object-1",
          kind: kind as SessionParticipantKind,
        }),
      ).toThrow("participant kind is invalid");
    },
  );

  it("gives a new participant an empty temporary modifier list", () => {
    const result = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    });

    expect(result.state.participants["hero-1"].temporaryModifiers).toEqual([]);
  });

  it("applies and removes temporary modifiers in insertion order", () => {
    const first: TemporaryModifier = {
      id: "modifier-1",
      participantId: "hero-1",
      label: "Cobertura",
      value: 2,
      appliesTo: ["defesa", "ataque"],
      source: "scene-1",
    };
    const second: TemporaryModifier = {
      id: "modifier-2",
      participantId: "hero-1",
      label: "Condição",
      value: -2,
    };
    const applied = applySessionEvent(
      applySessionEvent(createSessionState(), {
        type: "apply-temporary-modifier",
        modifier: first,
      }).state,
      { type: "apply-temporary-modifier", modifier: second },
    );

    expect(applied.state.participants["hero-1"].temporaryModifiers).toEqual([
      first,
      second,
    ]);

    const removed = applySessionEvent(applied.state, {
      type: "remove-temporary-modifier",
      participantId: "hero-1",
      modifierId: first.id,
    });
    expect(removed.state.participants["hero-1"].temporaryModifiers).toEqual([
      second,
    ]);
  });

  it("collects only applicable modifiers as check modifiers", () => {
    const modifiers: TemporaryModifier[] = [
      {
        id: "modifier-all",
        participantId: "hero-1",
        label: "Inspiração",
        value: 2,
      },
      {
        id: "modifier-skill",
        participantId: "hero-1",
        label: "Perícia treinada",
        value: 4,
        appliesTo: ["pericia"],
      },
      {
        id: "modifier-attack-defense",
        participantId: "hero-1",
        label: "Arma",
        value: 1,
        appliesTo: ["ataque", "defesa"],
      },
      {
        id: "modifier-other-hero",
        participantId: "hero-2",
        label: "Outro herói",
        value: 99,
      },
    ];
    let state = createSessionState();
    for (const modifier of modifiers) {
      state = applySessionEvent(state, {
        type: "apply-temporary-modifier",
        modifier,
      }).state;
    }

    expect(collectTemporaryModifiers(state, "hero-1", "pericia")).toEqual([
      { label: "Inspiração", value: 2 },
      { label: "Perícia treinada", value: 4 },
    ]);
    expect(collectTemporaryModifiers(state, "hero-1", "ataque")).toEqual([
      { label: "Inspiração", value: 2 },
      { label: "Arma", value: 1 },
    ]);
    expect(collectTemporaryModifiers(state, "hero-1", "salvamento")).toEqual([
      { label: "Inspiração", value: 2 },
    ]);
  });

  it.each(["pericia", "ataque", "salvamento", "defesa"] as const)(
    "projects active Impaired and Bound conditions into %s checks",
    (kind) => {
      let state = createSessionState();
      for (const [id, conditionId, label] of [
        ["impaired-1", "impaired", "Impaired"],
        ["bound-1", "bound", "Bound"],
      ] as const) {
        state = applySessionEvent(state, {
          type: "apply-condition",
          condition: {
            id,
            participantId: "hero-1",
            conditionId,
            label,
            components: ["check"],
          },
        }).state;
      }

      expect(collectTemporaryModifiers(state, "hero-1", kind)).toEqual([
        { label: "Impaired", value: -2 },
        { label: "Bound", value: -2 },
      ]);
    },
  );

  it.each(["pericia", "ataque", "salvamento", "defesa"] as const)(
    "projects generic Disabled as a -5 modifier for %s checks",
    (kind) => {
      const state = applySessionEvent(createSessionState(), {
        type: "apply-condition",
        condition: {
          id: "disabled-1",
          participantId: "hero-1",
          conditionId: "disabled",
          label: "Disabled",
          components: ["check"],
        },
      }).state;

      expect(collectTemporaryModifiers(state, "hero-1", kind)).toEqual([
        { label: "Disabled", value: -5 },
      ]);
    },
  );

  it("projects attack-specific conditions only into attack checks", () => {
    let state = createSessionState();
    for (const [id, conditionId, label] of [
      ["attack-impaired-1", "attack-impaired", "Attack Impaired"],
      ["attack-disabled-1", "attack-disabled", "Attack Disabled"],
    ] as const) {
      state = applySessionEvent(state, {
        type: "apply-condition",
        condition: {
          id,
          participantId: "hero-1",
          conditionId,
          label,
          components: ["check"],
        },
      }).state;
    }

    expect(collectTemporaryModifiers(state, "hero-1", "ataque")).toEqual([
      { label: "Attack Disabled", value: -5 },
    ]);
    expect(collectTemporaryModifiers(state, "hero-1", "pericia")).toEqual([]);
  });

  it.each(["exausto", "exhausted"] as const)(
    "projects %s as the Impaired part of Exhausted",
    (conditionId) => {
      const state = applySessionEvent(createSessionState(), {
        type: "apply-condition",
        condition: {
          id: `${conditionId}-1`,
          participantId: "hero-1",
          conditionId,
          label: conditionId,
          components: ["check", "movement"],
        },
      }).state;

      expect(collectTemporaryModifiers(state, "hero-1", "ataque")).toEqual([
        { label: conditionId, value: -2 },
      ]);
    },
  );

  it.each(["disabled-first", "impaired-first"] as const)(
    "uses Disabled precedence over generic Impaired regardless of order (%s)",
    (order) => {
      const conditionIds =
        order === "disabled-first"
          ? ["disabled", "exhausted"]
          : ["exhausted", "disabled"];
      let state = createSessionState();
      for (const [index, conditionId] of conditionIds.entries()) {
        state = applySessionEvent(state, {
          type: "apply-condition",
          condition: {
            id: `${conditionId}-${index}`,
            participantId: "hero-1",
            conditionId,
            label: conditionId,
            components: ["check"],
          },
        }).state;
      }

      expect(collectTemporaryModifiers(state, "hero-1", "ataque")).toEqual([
        { label: "disabled", value: -5 },
      ]);
    },
  );

  it("does not add condition modifiers when querying by temporary source", () => {
    const state = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: "disabled-1",
        participantId: "hero-1",
        conditionId: "disabled",
        label: "Disabled",
        components: ["check"],
      },
    }).state;

    expect(
      collectTemporaryModifiers(state, "hero-1", "ataque", "power-1"),
    ).toEqual([]);
  });

  it("keeps condition-derived penalties active when consuming one-shot modifiers", () => {
    let state = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: "impaired-1",
        participantId: "hero-1",
        conditionId: "impaired",
        label: "Impaired",
        components: ["check"],
      },
    }).state;
    state = applySessionEvent(state, {
      type: "apply-temporary-modifier",
      modifier: {
        id: "hero-point-bonus-1",
        participantId: "hero-1",
        label: "Hero point",
        value: 5,
        appliesTo: ["ataque"],
        consumption: "next-applicable-check",
      },
    }).state;

    const consumed = consumeTemporaryModifiersForCheck(
      state,
      "hero-1",
      "ataque",
      [],
    );

    expect(consumed.modifiers).toEqual([
      { label: "Hero point", value: 5 },
      { label: "Impaired", value: -2 },
    ]);
    expect(consumed.events).toEqual([
      {
        type: "remove-temporary-modifier",
        participantId: "hero-1",
        modifierId: "hero-point-bonus-1",
      },
    ]);
    expect(consumed.state.participants["hero-1"].conditions).toHaveLength(1);
    expect(consumed.state.participants["hero-1"].conditions[0]).toMatchObject({
      conditionId: "impaired",
    });
    expect(consumed.state.participants["hero-1"].temporaryModifiers).toEqual(
      [],
    );
  });

  it("rejects duplicate global modifier ids and makes missing removal idempotent", () => {
    const modifier: TemporaryModifier = {
      id: "modifier-1",
      participantId: "hero-1",
      label: "Bônus",
      value: 1,
    };
    const applied = applySessionEvent(createSessionState(), {
      type: "apply-temporary-modifier",
      modifier,
    });

    expect(() =>
      applySessionEvent(applied.state, {
        type: "apply-temporary-modifier",
        modifier: { ...modifier, participantId: "hero-2" },
      }),
    ).toThrow("temporary modifier id must be unique");

    const unchanged = applySessionEvent(applied.state, {
      type: "remove-temporary-modifier",
      participantId: "hero-1",
      modifierId: "missing-modifier",
    });
    expect(unchanged.changed).toBe(false);
    expect(unchanged.state).toBe(applied.state);
  });

  it("rejects invalid modifier ids, values, scopes, labels, and sources", () => {
    const base = {
      id: "modifier-1",
      participantId: "hero-1",
      label: "Bônus",
      value: 1,
    } satisfies TemporaryModifier;

    const invalidModifiers: ReadonlyArray<[string, TemporaryModifier, string]> =
      [
        [
          "id",
          { ...base, id: "   " },
          "temporary modifier id must not be empty",
        ],
        [
          "participant id",
          { ...base, participantId: "" },
          "participant id must not be empty",
        ],
        [
          "label",
          { ...base, label: "" },
          "temporary modifier label must not be empty",
        ],
        [
          "value",
          { ...base, value: 1.5 },
          "temporary modifier value must be a finite integer",
        ],
        [
          "value",
          { ...base, value: Infinity },
          "temporary modifier value must be a finite integer",
        ],
        [
          "scope",
          { ...base, appliesTo: [] },
          "temporary modifier appliesTo must be a non-empty list",
        ],
        [
          "scope",
          { ...base, appliesTo: ["pericia", "pericia"] },
          "temporary modifier appliesTo must not contain duplicates",
        ],
        [
          "scope",
          { ...base, appliesTo: ["iniciativa"] as unknown as CheckKind[] },
          "temporary modifier appliesTo contains an invalid check kind",
        ],
        [
          "source",
          { ...base, source: "   " },
          "temporary modifier source must not be empty",
        ],
      ];

    for (const [_field, modifier, message] of invalidModifiers) {
      expect(() =>
        applySessionEvent(createSessionState(), {
          type: "apply-temporary-modifier",
          modifier,
        }),
      ).toThrow(message);
    }
  });

  it("normalizes legacy participants without temporary modifiers", () => {
    const legacyState = {
      participants: {
        "hero-1": {
          conditions: [condition],
          damage: 2,
          fatigue: 3,
          heroPoints: 1,
          extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
        },
      },
    } as unknown as SessionState;
    const modifier: TemporaryModifier = {
      id: "modifier-legacy",
      participantId: "hero-1",
      label: "Bônus legado",
      value: 2,
    };

    const migrated = applySessionEvent(legacyState, {
      type: "apply-temporary-modifier",
      modifier,
    });

    expect(migrated.state.participants["hero-1"]).toEqual({
      conditions: [condition],
      damage: 2,
      fatigue: 3,
      heroPoints: 1,
      extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
      temporaryModifiers: [modifier],
    });
    expect(collectTemporaryModifiers(legacyState, "hero-1", "defesa")).toEqual(
      [],
    );
  });

  it("does not mutate modifier events, scopes, or participant state", () => {
    const appliesTo: CheckKind[] = ["ataque", "defesa"];
    const modifier: TemporaryModifier = {
      id: "modifier-immutable",
      participantId: "hero-1",
      label: "Bônus",
      value: 2,
      appliesTo,
    };
    const initial = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;
    const result = applySessionEvent(initial, {
      type: "apply-temporary-modifier",
      modifier,
    });

    expect(initial.participants["hero-1"].temporaryModifiers).toEqual([]);
    expect(modifier.appliesTo).toBe(appliesTo);
    expect(result.state.participants["hero-1"].temporaryModifiers[0]).not.toBe(
      modifier,
    );
    expect(
      result.state.participants["hero-1"].temporaryModifiers[0].appliesTo,
    ).not.toBe(appliesTo);
  });

  it("handles special participant and modifier ids as own properties", () => {
    const specialModifiers: TemporaryModifier[] = [
      {
        id: "__proto__",
        participantId: "__proto__",
        label: "Protótipo",
        value: 1,
      },
      {
        id: "constructor",
        participantId: "constructor",
        label: "Construtor",
        value: 2,
      },
    ];
    let state = createSessionState();
    for (const modifier of specialModifiers) {
      state = applySessionEvent(state, {
        type: "apply-temporary-modifier",
        modifier,
      }).state;
    }

    expect(state.participants["__proto__"].temporaryModifiers).toEqual([
      specialModifiers[0],
    ]);
    expect(state.participants["constructor"].temporaryModifiers).toEqual([
      specialModifiers[1],
    ]);
    expect(collectTemporaryModifiers(state, "__proto__", "defesa")).toEqual([
      { label: "Protótipo", value: 1 },
    ]);
  });

  it("accepts every valid temporary modifier duration", () => {
    const durations: TemporaryModifier["duration"][] = [
      { kind: "rounds", remaining: 2 },
      { kind: "scene" },
      { kind: "until-recovery" },
      { kind: "permanent" },
    ];
    let state = createSessionState();

    durations.forEach((duration, index) => {
      state = applySessionEvent(state, {
        type: "apply-temporary-modifier",
        modifier: {
          id: `duration-modifier-${index}`,
          participantId: "hero-1",
          label: `Duration modifier ${index}`,
          value: 1,
          duration,
        },
      }).state;
    });

    expect(
      state.participants["hero-1"].temporaryModifiers.map(
        (modifier) => modifier.duration,
      ),
    ).toEqual(durations);
  });

  it("advances session durations for conditions and temporary modifiers only", () => {
    const modifierRoundsTwo: TemporaryModifier = {
      id: "modifier-rounds-two",
      participantId: "hero-1",
      label: "Rounds two",
      value: 2,
      duration: { kind: "rounds", remaining: 2 },
    };
    const modifierRoundsOne: TemporaryModifier = {
      id: "modifier-rounds-one",
      participantId: "hero-1",
      label: "Rounds one",
      value: 1,
      duration: { kind: "rounds", remaining: 1 },
    };
    let state = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition,
    }).state;
    state = applySessionEvent(state, {
      type: "apply-condition",
      condition: {
        ...condition,
        id: "condition-instance-expiring",
        duration: { kind: "rounds", remaining: 1 },
      },
    }).state;
    state = applySessionEvent(state, {
      type: "apply-temporary-modifier",
      modifier: modifierRoundsTwo,
    }).state;
    state = applySessionEvent(state, {
      type: "apply-temporary-modifier",
      modifier: modifierRoundsOne,
    }).state;
    state = applySessionEvent(state, {
      type: "use-extra-effort",
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      benefit: "bonus",
    }).state;
    const before = state;

    const advanced = advanceSessionDurations(state);

    expect(advanced.participants["hero-1"]).toMatchObject({
      damage: 0,
      fatigue: 0,
      heroPoints: 1,
      extraEffort: { usedTurnKey: "round-1:hero-1", pendingFatigue: 1 },
    });
    expect(advanced.participants["hero-1"].conditions).toEqual([
      { ...condition, duration: { kind: "rounds", remaining: 2 } },
    ]);
    expect(advanced.participants["hero-1"].temporaryModifiers).toEqual([
      {
        ...modifierRoundsTwo,
        duration: { kind: "rounds", remaining: 1 },
      },
    ]);
    expect(before.participants["hero-1"].conditions).toHaveLength(2);
    expect(before.participants["hero-1"].temporaryModifiers).toHaveLength(2);
    expect(advanced).not.toBe(before);
    expect(advanced.participants["hero-1"]).not.toBe(
      before.participants["hero-1"],
    );
    expect(advanced.participants["hero-1"].temporaryModifiers[0]).not.toBe(
      before.participants["hero-1"].temporaryModifiers[0],
    );
  });

  it("keeps advanceConditionDurations limited to conditions", () => {
    const modifier: TemporaryModifier = {
      id: "modifier-rounds-two",
      participantId: "hero-1",
      label: "Rounds two",
      value: 2,
      duration: { kind: "rounds", remaining: 2 },
    };
    const state = applySessionEvent(
      applySessionEvent(createSessionState(), {
        type: "apply-condition",
        condition,
      }).state,
      { type: "apply-temporary-modifier", modifier },
    ).state;

    const advanced = advanceConditionDurations(state);

    expect(advanced.participants["hero-1"].conditions).toEqual([
      { ...condition, duration: { kind: "rounds", remaining: 2 } },
    ]);
    expect(advanced.participants["hero-1"].temporaryModifiers).toEqual([
      modifier,
    ]);
  });

  it("expires only scene duration entries when ending a scene", () => {
    const sceneCondition = {
      ...condition,
      id: "condition-scene",
      duration: { kind: "scene" },
    } satisfies ConditionInstance;
    const recoveryCondition = {
      ...condition,
      id: "condition-recovery",
      duration: { kind: "until-recovery" },
    } satisfies ConditionInstance;
    const sceneModifier: TemporaryModifier = {
      id: "modifier-scene",
      participantId: "hero-1",
      label: "Scene",
      value: 1,
      duration: { kind: "scene" },
    };
    const permanentModifier: TemporaryModifier = {
      id: "modifier-permanent",
      participantId: "hero-1",
      label: "Permanent",
      value: 1,
      duration: { kind: "permanent" },
    };
    let state = createSessionState();
    state = applySessionEvent(state, {
      type: "apply-condition",
      condition: sceneCondition,
    }).state;
    state = applySessionEvent(state, {
      type: "apply-condition",
      condition: recoveryCondition,
    }).state;
    state = applySessionEvent(state, {
      type: "apply-temporary-modifier",
      modifier: sceneModifier,
    }).state;
    state = applySessionEvent(state, {
      type: "apply-temporary-modifier",
      modifier: permanentModifier,
    }).state;
    state = applySessionEvent(state, {
      type: "record-damage",
      participantId: "hero-1",
      amount: 2,
    }).state;
    state = applySessionEvent(state, {
      type: "record-fatigue",
      participantId: "hero-1",
      amount: 1,
    }).state;
    state = applySessionEvent(state, {
      type: "use-extra-effort",
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      benefit: "action",
    }).state;

    const ended = endSessionScene(state);

    expect(ended.participants["hero-1"]).toMatchObject({
      damage: 2,
      fatigue: 1,
      extraEffort: { usedTurnKey: "round-1:hero-1", pendingFatigue: 1 },
    });
    expect(ended.participants["hero-1"].conditions).toEqual([
      recoveryCondition,
    ]);
    expect(ended.participants["hero-1"].temporaryModifiers).toEqual([
      permanentModifier,
    ]);
  });

  it("expires only until-recovery entries when recovering session state", () => {
    const sceneCondition = {
      ...condition,
      id: "condition-scene",
      duration: { kind: "scene" },
    } satisfies ConditionInstance;
    const recoveryCondition = {
      ...condition,
      id: "condition-recovery",
      duration: { kind: "until-recovery" },
    } satisfies ConditionInstance;
    const recoveryModifier: TemporaryModifier = {
      id: "modifier-recovery",
      participantId: "hero-1",
      label: "Recovery",
      value: 1,
      duration: { kind: "until-recovery" },
    };
    const permanentModifier: TemporaryModifier = {
      id: "modifier-permanent",
      participantId: "hero-1",
      label: "Permanent",
      value: 1,
      duration: { kind: "permanent" },
    };
    let state = createSessionState();
    state = applySessionEvent(state, {
      type: "apply-condition",
      condition: sceneCondition,
    }).state;
    state = applySessionEvent(state, {
      type: "apply-condition",
      condition: recoveryCondition,
    }).state;
    state = applySessionEvent(state, {
      type: "apply-temporary-modifier",
      modifier: recoveryModifier,
    }).state;
    state = applySessionEvent(state, {
      type: "apply-temporary-modifier",
      modifier: permanentModifier,
    }).state;
    state = applySessionEvent(state, {
      type: "record-damage",
      participantId: "hero-1",
      amount: 2,
    }).state;
    state = applySessionEvent(state, {
      type: "use-extra-effort",
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      benefit: "speed",
    }).state;

    const recovered = recoverSessionState(state);

    expect(recovered.participants["hero-1"]).toMatchObject({
      damage: 2,
      fatigue: 0,
      extraEffort: { usedTurnKey: "round-1:hero-1", pendingFatigue: 1 },
    });
    expect(recovered.participants["hero-1"].conditions).toEqual([
      sceneCondition,
    ]);
    expect(recovered.participants["hero-1"].temporaryModifiers).toEqual([
      permanentModifier,
    ]);
  });

  it("recovers Fatigued and Exhausted aliases after comfortable rest", () => {
    let state = createSessionState();
    for (const [index, conditionId] of [
      "fatigado",
      "fatigued",
      "exausto",
      "exhausted",
    ].entries()) {
      state = applySessionEvent(state, {
        type: "apply-condition",
        condition: {
          id: `fatigue-${index}`,
          participantId: "hero-1",
          conditionId,
          label: conditionId,
          components: ["movement", "check"],
        },
      }).state;
    }
    state = applySessionEvent(state, {
      type: "apply-condition",
      condition: {
        id: "villain-fatigued",
        participantId: "villain-1",
        conditionId: "fatigued",
        label: "Fatigued",
        components: ["movement"],
      },
    }).state;
    const before = structuredClone(state);

    const recovered = recoverSessionFatigue(state, {
      participantId: "hero-1",
      hours: 1,
      comfortable: true,
    });

    expect(recovered.participants["hero-1"].conditions).toEqual([]);
    expect(recovered.participants["villain-1"].conditions).toHaveLength(1);
    expect(recovered).not.toBe(state);
    expect(state).toEqual(before);
  });

  it.each([
    { hours: 0, comfortable: true },
    { hours: 0.99, comfortable: true },
    { hours: 1, comfortable: false },
  ])("does not recover fatigue without qualifying rest (%s)", (rest) => {
    const state = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: "fatigued-1",
        participantId: "hero-1",
        conditionId: "fatigued",
        label: "Fatigued",
        components: ["movement"],
      },
    }).state;

    const recovered = recoverSessionFatigue(state, {
      participantId: "hero-1",
      ...rest,
    });

    expect(recovered).toBe(state);
    expect(recovered.participants["hero-1"].conditions).toHaveLength(1);
  });

  it("is idempotent and participant-scoped", () => {
    const state = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: "fatigued-1",
        participantId: "hero-1",
        conditionId: "fatigued",
        label: "Fatigued",
        components: ["movement"],
      },
    }).state;

    const recovered = recoverSessionFatigue(state, {
      participantId: "hero-1",
      hours: 1,
      comfortable: true,
    });
    const repeated = recoverSessionFatigue(recovered, {
      participantId: "hero-1",
      hours: 1,
      comfortable: true,
    });

    expect(repeated).toBe(recovered);
    expect(
      recoverSessionFatigue(state, {
        participantId: "villain-1",
        hours: 1,
        comfortable: true,
      }),
    ).toBe(state);
  });

  it("rejects invalid rest recovery input", () => {
    const state = createSessionState();

    expect(() => recoverSessionFatigue(state, null as never)).toThrow(
      "request must be an object",
    );
    expect(() =>
      recoverSessionFatigue(state, {
        participantId: "",
        hours: 1,
        comfortable: true,
      }),
    ).toThrow("participant id");
    expect(() =>
      recoverSessionFatigue(state, {
        participantId: "hero-1",
        hours: -1,
        comfortable: true,
      }),
    ).toThrow("non-negative");
    expect(() =>
      recoverSessionFatigue(state, {
        participantId: "hero-1",
        hours: 1,
        comfortable: "yes",
      } as never),
    ).toThrow("comfort must be boolean");
  });

  it("normalizes legacy participants when advancing session durations", () => {
    const legacyState = {
      participants: {
        "hero-1": {
          conditions: [condition],
          damage: 2,
          fatigue: 3,
          heroPoints: 1,
          extraEffort: { usedTurnKey: null, pendingFatigue: 1 },
        },
      },
    } as unknown as SessionState;

    expect(advanceSessionDurations(legacyState).participants["hero-1"]).toEqual(
      {
        conditions: [
          { ...condition, duration: { kind: "rounds", remaining: 2 } },
        ],
        damage: 2,
        fatigue: 3,
        heroPoints: 1,
        extraEffort: { usedTurnKey: null, pendingFatigue: 1 },
        temporaryModifiers: [],
      },
    );
  });

  it("rejects invalid temporary modifier durations", () => {
    const base: TemporaryModifier = {
      id: "modifier-1",
      participantId: "hero-1",
      label: "Bonus",
      value: 1,
    };

    expect(() =>
      applySessionEvent(createSessionState(), {
        type: "apply-temporary-modifier",
        modifier: {
          ...base,
          duration: { kind: "rounds", remaining: 1.5 },
        },
      }),
    ).toThrow("condition duration remaining must be a non-negative integer");
    expect(() =>
      applySessionEvent(createSessionState(), {
        type: "apply-temporary-modifier",
        modifier: {
          ...base,
          duration: {
            kind: "invalid",
          } as unknown as TemporaryModifier["duration"],
        },
      }),
    ).toThrow("condition duration kind is invalid");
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
      temporaryModifiers: [],
    });
  });

  it("records an adjudicated Hero Point and spends it for a valid purpose", () => {
    const initial = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
    }).state;
    const recorded = applySessionEvent(initial, {
      type: "record-complication",
      occurrenceId: "occurrence-1",
      sceneId: "scene-1",
      participantId: "hero-1",
      complicationId: "complication-1",
      complicationName: "Proteção",
      complicationDescription: "Protege alguém vulnerável.",
      description: "A pessoa ficou em perigo.",
      source: "gm-complication",
    }).state;
    const granted = applySessionEvent(recorded, {
      type: "grant-hero-point",
      participantId: "hero-1",
      source: "complication",
      occurrenceId: "occurrence-1",
      reason: "O GM confirmou a adjudicação da complicação.",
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
            conditions: [
              {
                id: "extra-effort-fatigue:hero-1:fatigado:1",
                participantId: "hero-1",
                conditionId: "fatigado",
                label: "Fatigado",
                components: ["condition"],
                source: "extra-effort",
              },
            ],
            damage: 1,
            fatigue: 1,
            heroPoints: 1,
            extraEffort: {
              usedTurnKey: "round-1:hero-1",
              pendingFatigue: 0,
            },
            temporaryModifiers: [],
          },
        },
      },
    });
    expect(repeated.changed).toBe(false);
    expect(repeated.state).toBe(applied.state);
  });

  it("cancels one pending extra effort fatigue unit without applying it", () => {
    const registered = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
    }).state;
    const used = applySessionEvent(registered, {
      type: "use-extra-effort",
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      benefit: "save",
    });

    const canceled = applySessionEvent(used.state, {
      type: "cancel-extra-effort-fatigue",
      participantId: "hero-1",
    });

    expect(canceled).toEqual({
      changed: true,
      state: {
        participants: {
          "hero-1": {
            conditions: [],
            damage: 0,
            fatigue: 0,
            heroPoints: 1,
            kind: "character",
            extraEffort: {
              usedTurnKey: "round-1:hero-1",
              pendingFatigue: 0,
            },
            temporaryModifiers: [],
          },
        },
      },
    });
  });

  it("cancels only one unit when multiple extra effort fatigue units are pending", () => {
    let state = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
    }).state;
    for (const turnKey of ["round-1:hero-1", "round-2:hero-1"]) {
      state = applySessionEvent(state, {
        type: "use-extra-effort",
        participantId: "hero-1",
        turnKey,
        benefit: "save",
      }).state;
    }

    const canceled = applySessionEvent(state, {
      type: "cancel-extra-effort-fatigue",
      participantId: "hero-1",
    });

    expect(canceled.state.participants["hero-1"].extraEffort).toEqual({
      usedTurnKey: "round-2:hero-1",
      pendingFatigue: 1,
    });
  });

  it("keeps the same state when there is no pending fatigue to cancel", () => {
    const state = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
    }).state;

    const canceled = applySessionEvent(state, {
      type: "cancel-extra-effort-fatigue",
      participantId: "hero-1",
    });

    expect(canceled).toEqual({ changed: false, state });
  });

  it("progresses extra effort fatigue from Fatigued to Exhausted to Incapacitated", () => {
    let state = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;

    for (const [index, conditionId] of [
      "fatigado",
      "exausto",
      "incapacitado",
    ].entries()) {
      state = applySessionEvent(state, {
        type: "use-extra-effort",
        participantId: "hero-1",
        turnKey: `round-${index + 1}:hero-1`,
        benefit: "save",
      }).state;
      state = applySessionEvent(state, {
        type: "apply-extra-effort-fatigue",
        participantId: "hero-1",
      }).state;

      expect(state.participants["hero-1"].conditions).toEqual([
        expect.objectContaining({
          conditionId,
          label:
            conditionId === "fatigado"
              ? "Fatigado"
              : conditionId === "exausto"
                ? "Exausto"
                : "Incapacitado",
          source: "extra-effort",
        }),
      ]);
    }

    expect(state.participants["hero-1"].fatigue).toBe(3);
    expect(state.participants["hero-1"].extraEffort.pendingFatigue).toBe(0);
  });

  it("processes multiple pending fatigue units without exceeding Incapacitated", () => {
    let state = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;
    for (const turnKey of ["round-1:hero-1", "round-2:hero-1"]) {
      state = applySessionEvent(state, {
        type: "use-extra-effort",
        participantId: "hero-1",
        turnKey,
        benefit: "save",
      }).state;
    }

    const applied = applySessionEvent(state, {
      type: "apply-extra-effort-fatigue",
      participantId: "hero-1",
    });

    expect(applied.state.participants["hero-1"]).toMatchObject({
      fatigue: 2,
      extraEffort: { pendingFatigue: 0 },
      conditions: [expect.objectContaining({ conditionId: "exausto" })],
    });
  });

  it.each([
    ["fatigued", "exausto"],
    ["exhausted", "incapacitado"],
    ["incapacitated", "incapacitated"],
  ] as const)(
    "recognizes existing condition alias %s during progression",
    (existingConditionId, expectedConditionId) => {
      let state = applySessionEvent(createSessionState(), {
        type: "apply-condition",
        condition: {
          id: "existing-fatigue",
          participantId: "hero-1",
          conditionId: existingConditionId,
          label: existingConditionId,
          components: ["condition"],
        },
      }).state;
      state = applySessionEvent(state, {
        type: "use-extra-effort",
        participantId: "hero-1",
        turnKey: "round-1:hero-1",
        benefit: "save",
      }).state;

      const applied = applySessionEvent(state, {
        type: "apply-extra-effort-fatigue",
        participantId: "hero-1",
      });

      expect(applied.state.participants["hero-1"].conditions).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ conditionId: expectedConditionId }),
        ]),
      );
    },
  );

  it("preserves unrelated conditions, input state, and generated id uniqueness", () => {
    let state = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: "unrelated",
        participantId: "hero-1",
        conditionId: "alerta",
        label: "Alerta",
        components: ["condition"],
      },
    }).state;
    state = applySessionEvent(state, {
      type: "apply-condition",
      condition: {
        id: "existing-fatigued",
        participantId: "hero-1",
        conditionId: "fatigued",
        label: "Fatigued",
        components: ["condition"],
      },
    }).state;
    state = applySessionEvent(state, {
      type: "use-extra-effort",
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      benefit: "save",
    }).state;
    const before = structuredClone(state);
    const applied = applySessionEvent(state, {
      type: "apply-extra-effort-fatigue",
      participantId: "hero-1",
    });

    expect(state).toEqual(before);
    expect(applied.state.participants["hero-1"].conditions).toEqual([
      expect.objectContaining({ conditionId: "alerta" }),
      expect.objectContaining({
        conditionId: "exausto",
        id: "extra-effort-fatigue:hero-1:exausto:1",
      }),
    ]);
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
        occurrenceId: "occurrence-1",
        reason: "GM adjudication",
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
    const used = applySessionEvent(recorded.state, {
      type: "use-extra-effort",
      participantId: "__proto__",
      turnKey: "round-1:__proto__",
      benefit: "action",
    });
    const fatigued = applySessionEvent(used.state, {
      type: "apply-extra-effort-fatigue",
      participantId: "__proto__",
    });
    const registered = applySessionEvent(recorded.state, {
      type: "register-participant",
      participantId: "constructor",
      kind: "character",
    }).state;
    const complication = applySessionEvent(registered, {
      type: "record-complication",
      occurrenceId: "occurrence-constructor",
      sceneId: "scene-1",
      participantId: "constructor",
      complicationId: "complication-1",
      complicationName: "Complicação",
      complicationDescription: "Descrição da complicação.",
      description: "Ocorrência registrada.",
      source: "gm-complication",
    }).state;
    const granted = applySessionEvent(complication, {
      type: "grant-hero-point",
      participantId: "constructor",
      source: "complication",
      occurrenceId: "occurrence-constructor",
      reason: "Adjudicação do GM.",
    });

    expect(recorded.state.participants["__proto__"].damage).toBe(1);
    expect(fatigued.state.participants["__proto__"].fatigue).toBe(1);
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

  it("rejects temporary modifier fields inherited from a prototype", () => {
    const inherited = Object.create({
      id: "modifier-1",
      participantId: "hero-1",
      label: "Bônus",
      value: 1,
    }) as TemporaryModifier;

    expect(() =>
      applySessionEvent(createSessionState(), {
        type: "apply-temporary-modifier",
        modifier: inherited,
      }),
    ).toThrow("temporary modifier fields must be own properties");
  });

  it.each(["appliesTo", "source"])(
    "does not mask an inherited modifier %s field",
    (field) => {
      const modifier: TemporaryModifier = {
        id: "modifier-1",
        participantId: "hero-1",
        label: "Bônus",
        value: 1,
      };
      const inheritedModifier = Object.create({
        [field]: field === "appliesTo" ? ["pericia"] : "origem",
      }) as TemporaryModifier;
      Object.assign(inheritedModifier, modifier);

      const state = {
        participants: {
          "hero-1": {
            conditions: [],
            damage: 0,
            fatigue: 0,
            heroPoints: 1,
            extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
            temporaryModifiers: [inheritedModifier],
          },
        },
      } as unknown as SessionState;

      expect(() =>
        collectTemporaryModifiers(state, "hero-1", "pericia"),
      ).toThrow(/own properties|temporary modifiers/);
    },
  );

  it("does not mask an inherited participant temporaryModifiers field", () => {
    const modifier: TemporaryModifier = {
      id: "modifier-1",
      participantId: "hero-1",
      label: "Bônus",
      value: 1,
    };
    const participant = Object.create({ temporaryModifiers: [modifier] });
    Object.assign(participant, {
      conditions: [],
      damage: 0,
      fatigue: 0,
      heroPoints: 1,
      extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
    });

    expect(() =>
      collectTemporaryModifiers(
        { participants: { "hero-1": participant } } as SessionState,
        "hero-1",
        "pericia",
      ),
    ).toThrow("temporary modifier fields must be own properties");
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
      temporaryModifiers: [],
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
        } as unknown as SessionState,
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
      temporaryModifiers: [],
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
            temporaryModifiers: [],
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
      temporaryModifiers: [],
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
      temporaryModifiers: [],
    });
    expect(removed.state.participants["hero-1"]).toEqual({
      conditions: [],
      damage: 2,
      fatigue: 0,
      heroPoints: 1,
      extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
      temporaryModifiers: [],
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
          temporaryModifiers: [],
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
          temporaryModifiers: [],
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
          temporaryModifiers: [],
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

describe("GM skill adjudication", () => {
  it("records contextual GM decisions without mutating participants", () => {
    const state = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero",
      kind: "character",
    }).state;
    const event = {
      type: "gm-adjudicate-skill-check",
      participantId: "hero",
      skillId: "PERSUASAO",
      contextualUseId: "influence-attitude",
      taskContext: "At the gate",
      resultSummary: "Three degrees",
      gmDecision: "The guide offers directions, not access",
    } as const;
    const resolved = applySessionEvent(state, event).state;
    expect(resolved.gmSkillAdjudications).toEqual([event]);
    expect(resolved.participants).toBe(state.participants);
    expect(() =>
      applySessionEvent(state, { ...event, skillId: "INTUICAO" }),
    ).toThrow(/uso contextual/);
  });

  it("appends a GM skill adjudication without modifying other session state", () => {
    const initial = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
    }).state;
    const event = {
      type: "gm-adjudicate-skill-check",
      participantId: "hero-1",
      skillId: "ACRO",
      specialization: "parkour",
      taskContext: "jumping over a gap",
      gmApproved: true,
      resultSummary: "success",
      gmDecision: "it worked",
    } as unknown as SessionEvent;

    const applied = applySessionEvent(initial, event);

    expect(applied.changed).toBe(true);
    expect(
      (applied.state as unknown as { gmSkillAdjudications: unknown[] })
        .gmSkillAdjudications,
    ).toEqual([
      {
        type: "gm-adjudicate-skill-check",
        participantId: "hero-1",
        skillId: "ACRO",
        specialization: "parkour",
        taskContext: "jumping over a gap",
        gmApproved: true,
        resultSummary: "success",
        gmDecision: "it worked",
      },
    ]);
    expect(applied.state.participants).toEqual(initial.participants);
    expect(applied.state.equipmentLifecycle).toEqual(
      initial.equipmentLifecycle,
    );
    expect(applied.state.complicationOccurrences).toEqual(
      initial.complicationOccurrences,
    );
  });
});
