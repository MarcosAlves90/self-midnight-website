import { describe, expect, it } from "vitest";
import {
  applySessionEvent,
  createSessionState,
  type ConditionInstance,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import { recoverNaturalDamage } from "./damage-recovery";

const damageSource = "damage-resistance";

function condition(
  conditionId: string,
  id: string,
): ConditionInstance {
  return {
    id,
    participantId: "hero-1",
    conditionId,
    label: conditionId,
    components: ["condition"],
    source: damageSource,
  };
}

function withEntry(
  state: SessionState,
  event: SessionEvent,
): SessionState {
  return applySessionEvent(state, event).state;
}

describe("recoverNaturalDamage", () => {
  it("removes one eligible damage condition, worst first", () => {
    let state = createSessionState();
    state = withEntry(state, {
      type: "apply-condition",
      condition: condition("abatido", "damage-abatido"),
    });
    state = withEntry(state, {
      type: "apply-condition",
      condition: condition("incapacitado", "damage-incapacitado"),
    });
    state = withEntry(state, {
      type: "apply-temporary-modifier",
      modifier: {
        id: "damage-penalty-1",
        participantId: "hero-1",
        label: "Dano: penalidade de Resistência",
        value: -1,
        appliesTo: ["salvamento"],
        source: damageSource,
      },
    });

    const result = recoverNaturalDamage(state, "hero-1");

    expect(result.step).toMatchObject({
      kind: "condition",
      conditionId: "incapacitado",
      conditionInstanceId: "damage-incapacitado",
    });
    expect(result.state.participants["hero-1"].conditions).toEqual([
      condition("abatido", "damage-abatido"),
    ]);
    expect(result.state.participants["hero-1"].temporaryModifiers).toHaveLength(
      1,
    );
    expect(result.changed).toBe(true);
  });

  it("removes one resistance penalty only after all three conditions", () => {
    let state = createSessionState();
    state = withEntry(state, {
      type: "apply-temporary-modifier",
      modifier: {
        id: "damage-penalty-1",
        participantId: "hero-1",
        label: "Dano: penalidade de Resistência",
        value: -1,
        appliesTo: ["salvamento"],
        source: damageSource,
      },
    });
    const result = recoverNaturalDamage(state, "hero-1");

    expect(result.step).toMatchObject({
      kind: "penalty",
      modifierId: "damage-penalty-1",
    });
    expect(result.state.participants["hero-1"].temporaryModifiers).toEqual([]);
  });

  it("allows Incurable damage to recover normally and leaves numeric damage untouched", () => {
    let state = createSessionState();
    state = withEntry(state, {
      type: "record-damage",
      participantId: "hero-1",
      amount: 4,
    });
    state = withEntry(state, {
      type: "apply-condition",
      condition: {
        ...condition("tonto", "damage-tonto"),
        incurable: true,
      },
    });

    const result = recoverNaturalDamage(state, "hero-1");

    expect(result.step.kind).toBe("condition");
    expect(result.state.participants["hero-1"].conditions).toEqual([]);
    expect(result.state.participants["hero-1"].damage).toBe(4);
  });

  it("does not recover objects or Moribundo/Morto participants", () => {
    let objectState = createSessionState();
    objectState = withEntry(objectState, {
      type: "register-participant",
      participantId: "object-1",
      kind: "object",
    });
    expect(recoverNaturalDamage(objectState, "object-1").step).toEqual({
      kind: "ineligible",
      reason: "object",
    });

    let dyingState = createSessionState();
    dyingState = withEntry(dyingState, {
      type: "apply-condition",
      condition: condition("moribundo", "dying-1"),
    });
    expect(recoverNaturalDamage(dyingState, "hero-1").step).toEqual({
      kind: "ineligible",
      reason: "moribundo",
    });

    let deadState = createSessionState();
    deadState = withEntry(deadState, {
      type: "apply-condition",
      condition: condition("morto", "dead-1"),
    });
    expect(recoverNaturalDamage(deadState, "hero-1").step).toEqual({
      kind: "ineligible",
      reason: "morto",
    });
  });
});
