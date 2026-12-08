import { describe, expect, it } from "vitest";

import { resolveSavingThrow } from "../../combat-resolution";
import {
  applySessionEvent,
  collectTemporaryModifiers,
  createSessionState,
  type ConditionInstance,
  type SessionState,
} from "../../session-state";
import {
  applyDamageResistanceConsequences,
  DAMAGE_RESISTANCE_SOURCE,
} from "./apply-damage-resistance-consequences";

const request = {
  attackerId: "hero-1",
  targetId: "villain-1",
  effectId: "dano",
  save: "resistencia" as const,
  modifiers: [{ label: "Resistência", value: 5 }],
  difficulty: { label: "CD de Resistência", value: 20, kind: "cd" as const },
};

function resolveSavingThrowFor(d20: number) {
  return resolveSavingThrow(request, () => d20);
}

function condition(
  conditionId: string,
  overrides: Partial<ConditionInstance> = {},
): ConditionInstance {
  return {
    id: `existing-${conditionId}`,
    participantId: "villain-1",
    conditionId,
    label: conditionId,
    components: ["condition"],
    source: DAMAGE_RESISTANCE_SOURCE,
    ...overrides,
  };
}

function withCondition(
  conditionValue: ConditionInstance,
  state: SessionState = createSessionState(),
): SessionState {
  return applySessionEvent(state, {
    type: "apply-condition",
    condition: conditionValue,
  }).state;
}

describe("applyDamageResistanceConsequences", () => {
  it.each([[14, 4, "incapacitado"], [15, 0, undefined]] as const)(
    "applies the minion Damage consequence without altering a die of %s",
    (die, degree, conditionId) => {
      const rolled = resolveSavingThrowFor(die);
      const original = structuredClone(rolled);
      const result = applyDamageResistanceConsequences(createSessionState(), rolled, "hero-1", {
        targetIsMinion: true,
      });
      expect(result.resolution).toBe(rolled);
      expect(rolled).toEqual(original);
      expect(result.degree).toBe(degree);
      expect(result.state.participants["villain-1"]?.conditions[0]?.conditionId).toBe(conditionId);
    },
  );

  it("does nothing when the target resists", () => {
    const state = createSessionState();

    const result = applyDamageResistanceConsequences(
      state,
      resolveSavingThrowFor(15),
      "hero-1",
    );

    expect(result).toMatchObject({
      state,
      degree: 0,
      events: [],
      changed: false,
    });
  });

  it.each([[10, 1], [9, 2], [5, 2], [4, 3]])(
    "applies the correct damage degree for a resistance die of %i",
    (d20, degree) => {
      const result = applyDamageResistanceConsequences(
        createSessionState(),
        resolveSavingThrowFor(d20),
        "hero-1",
      );
      expect(result.degree).toBe(degree);
      expect(result.events.some(({ type }) => type === "apply-condition")).toBe(degree > 1);
    },
  );

  it("adds one recoverable cumulative penalty for one degree", () => {
    const stateWithOtherModifier = applySessionEvent(createSessionState(), {
      type: "apply-temporary-modifier",
      modifier: {
        id: "other-save-modifier",
        participantId: "villain-1",
        label: "Outro salvamento",
        value: 3,
        appliesTo: ["salvamento"],
        source: "other-effect",
      },
    }).state;
    const result = applyDamageResistanceConsequences(
      stateWithOtherModifier,
      resolveSavingThrowFor(14),
      "hero-1",
    );

    expect(result.degree).toBe(1);
    expect(result.events).toEqual([
      {
        type: "apply-temporary-modifier",
        modifier: {
          id: "damage-resistance:penalty:villain-1:1",
          participantId: "villain-1",
          label: "Dano: penalidade de Resistência",
          value: -1,
          appliesTo: ["salvamento"],
          source: DAMAGE_RESISTANCE_SOURCE,
          duration: { kind: "until-recovery" },
        },
      },
    ]);
    expect(
      collectTemporaryModifiers(
        result.state,
        "villain-1",
        "salvamento",
        DAMAGE_RESISTANCE_SOURCE,
      ),
    ).toEqual([{ label: "Dano: penalidade de Resistência", value: -1 }]);
    expect(
      collectTemporaryModifiers(result.state, "villain-1", "salvamento"),
    ).toEqual([
      { label: "Outro salvamento", value: 3 },
      { label: "Dano: penalidade de Resistência", value: -1 },
    ]);
  });

  it("adds Tonto for two degrees until the target's next turn", () => {
    const result = applyDamageResistanceConsequences(
      createSessionState(),
      resolveSavingThrowFor(9),
      "hero-1",
    );

    expect(result.degree).toBe(2);
    expect(result.state.participants["villain-1"].conditions).toMatchObject([
      {
        conditionId: "tonto",
        label: "Tonto",
        source: DAMAGE_RESISTANCE_SOURCE,
        duration: { kind: "turns", remaining: 1 },
      },
    ]);
    expect(result.events.map((event) => event.type)).toEqual([
      "apply-temporary-modifier",
      "apply-condition",
    ]);
  });

  it("adds Abatido for three degrees and replaces it with Incapacitado when repeated", () => {
    const first = applyDamageResistanceConsequences(
      createSessionState(),
      resolveSavingThrowFor(4),
      "hero-1",
    );
    expect(first.degree).toBe(3);
    expect(first.state.participants["villain-1"].conditions).toMatchObject([
      {
        conditionId: "abatido",
        duration: { kind: "until-recovery" },
      },
    ]);

    const repeated = applyDamageResistanceConsequences(
      first.state,
      resolveSavingThrowFor(4),
      "hero-1",
    );

    expect(repeated.state.participants["villain-1"].conditions).toMatchObject([
      { conditionId: "incapacitado" },
    ]);
    expect(repeated.events.map((event) => event.type)).toEqual([
      "apply-temporary-modifier",
      "remove-condition",
      "apply-condition",
    ]);
  });

  it.each([
    ["incapacitado", "moribundo"],
    ["moribundo", "morto"],
  ] as const)(
    "escalates %s after a failed resistance to %s",
    (current, next) => {
      const state = withCondition(condition(current));
      const result = applyDamageResistanceConsequences(
        state,
        resolveSavingThrowFor(14),
        "hero-1",
      );

      expect(result.state.participants["villain-1"].conditions).toMatchObject([
        { conditionId: next },
      ]);
    },
  );

  it("starts Dying from a Damage failure while incapacitated by fatigue, without removing fatigue", () => {
    const fatigue = condition("incapacitado", { id: "fatigue-incapacity", source: "extra-effort-fatigue" });
    const state = withCondition(fatigue);
    const failed = applyDamageResistanceConsequences(state, resolveSavingThrowFor(14), "hero-1");
    expect(failed.state.participants["villain-1"].conditions).toEqual([
      fatigue,
      expect.objectContaining({ conditionId: "moribundo", source: DAMAGE_RESISTANCE_SOURCE }),
    ]);
    expect(applyDamageResistanceConsequences(state, resolveSavingThrowFor(20), "hero-1").state).toBe(state);
  });

  it("wakes from a rolled incoming resistance without clearing another condition", () => {
    const asleep = condition("adormecido", { id: "sleep", source: "power:sleep:effect:aflicao" });
    const dazed = condition("tonto", { id: "unrelated-dazed", source: "other" });
    const state = applySessionEvent(withCondition(asleep), {
      type: "apply-condition", condition: dazed,
    }).state;
    const result = applyDamageResistanceConsequences(state, resolveSavingThrowFor(20), "hero-1");
    expect(result.state.participants["villain-1"].conditions).toEqual([dazed]);
    expect(result.events).toEqual([
      { type: "remove-condition", participantId: "villain-1", conditionInstanceId: "sleep" },
    ]);
  });

  it("keeps existing unrelated conditions and does not mutate inputs", () => {
    const unrelated = condition("atordoado", {
      id: "unrelated",
      source: "affliction:power-1",
    });
    const state = withCondition(unrelated);
    const before = structuredClone(state);

    const result = applyDamageResistanceConsequences(
      state,
      resolveSavingThrowFor(5),
      "hero-1",
    );

    expect(state).toEqual(before);
    expect(result.state.participants["villain-1"].conditions).toContainEqual(
      unrelated,
    );
  });
});
