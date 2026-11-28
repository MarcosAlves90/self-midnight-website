import { adjudicateDeviceLifecycle } from "@/modules/asset-uses/domain/device-lifecycle";
import { describe, expect, it } from "vitest";

import {
  applySessionEvent,
  createSessionState,
  type AbilityId,
  type ConditionInstance,
  type RegenerationProfile,
  type SessionState,
} from "../index";
import { DAMAGE_RESISTANCE_SOURCE } from "./damage-recovery";
import { advanceRegeneration } from "./regeneration";

const profile: RegenerationProfile = {
  powerId: "power-regeneration",
  effectId: "regeneracao",
  rank: 5,
};

function register(
  state: SessionState,
  participantId = "hero-1",
  regeneration = profile,
  kind: "character" | "object" = "character",
  absentAbilities?: readonly AbilityId[],
): SessionState {
  return applySessionEvent(state, {
    type: "register-participant",
    participantId,
    kind,
    regeneration,
    ...(absentAbilities === undefined ? {} : { absentAbilities }),
  }).state;
}

function condition(
  conditionId: string,
  id: string,
  overrides: Partial<ConditionInstance> = {},
): ConditionInstance {
  return {
    id,
    participantId: "hero-1",
    conditionId,
    label: conditionId,
    components: ["condition"],
    source: DAMAGE_RESISTANCE_SOURCE,
    ...overrides,
  };
}

function addCondition(
  state: SessionState,
  value: ConditionInstance,
): SessionState {
  return applySessionEvent(state, {
    type: "apply-condition",
    condition: value,
  }).state;
}

function addPenalty(
  state: SessionState,
  id: string,
  incurable = false,
): SessionState {
  return applySessionEvent(state, {
    type: "apply-temporary-modifier",
    modifier: {
      id,
      participantId: "hero-1",
      label: "Dano: penalidade de Resistência",
      value: -1,
      appliesTo: ["salvamento"],
      source: DAMAGE_RESISTANCE_SOURCE,
      ...(incurable ? { incurable: true } : {}),
    },
  }).state;
}

describe("advanceRegeneration", () => {
  it("suspends the linked Device recovery until its original power is restored", () => {
    const initial = addPenalty(register(createSessionState()), "regeneration-device-damage");
    const actor = "hero-1";
    const asset = { kind: "device" as const, id: "regen-device", name: "Núcleo", pointCost: 5, linkedPowerIds: [profile.powerId] };
    const lose = adjudicateDeviceLifecycle(initial, [asset], new Set([profile.powerId]), {
      participantId: actor, assetId: asset.id, operation: "off-action-loss",
    });
    expect(advanceRegeneration(lose, actor)).toMatchObject({ state: lose, changed: false, phase: "source-unavailable" });
    const recover = adjudicateDeviceLifecycle(lose, [asset], new Set([profile.powerId]), {
      participantId: actor, assetId: asset.id, operation: "recover",
    });
    const resumed = advanceRegeneration(recover, actor);
    expect(resumed.state.participants[actor].regeneration).toMatchObject({ powerId: profile.powerId, penaltyProgress: 5 });
  });

  it("distributes a rank 5 penalty recovery across two action rounds", () => {
    let state = register(createSessionState());
    state = addPenalty(state, "damage-penalty-1");

    const first = advanceRegeneration(state, "hero-1");
    expect(first.removedPenaltyIds).toEqual([]);
    expect(first.state.participants["hero-1"].regeneration).toMatchObject({
      penaltyProgress: 5,
      conditionProgress: 0,
    });

    const second = advanceRegeneration(first.state, "hero-1");
    expect(second.removedPenaltyIds).toEqual(["damage-penalty-1"]);
    expect(second.state.participants["hero-1"].temporaryModifiers).toEqual([]);
    expect(second.state.participants["hero-1"].regeneration).toMatchObject({
      penaltyProgress: 0,
      conditionProgress: 0,
    });
  });

  it("finishes penalties before beginning condition recovery", () => {
    let state = register(createSessionState(), "hero-1", {
      ...profile,
      rank: 10,
    });
    state = addPenalty(state, "damage-penalty-1");
    state = addCondition(
      state,
      condition("incapacitado", "damage-incapacitado"),
    );

    const afterPenalty = advanceRegeneration(state, "hero-1");
    expect(afterPenalty.removedPenaltyIds).toEqual(["damage-penalty-1"]);
    expect(afterPenalty.removedConditionIds).toEqual([]);

    const afterCondition = advanceRegeneration(afterPenalty.state, "hero-1");
    expect(afterCondition.removedConditionIds).toEqual(["damage-incapacitado"]);
  });

  it("allows Persistent Regeneration to recover Incurable damage", () => {
    let state = register(createSessionState(), "hero-1", {
      ...profile,
      rank: 10,
      persistent: true,
    });
    state = addPenalty(state, "incurable-penalty", true);
    state = addCondition(
      state,
      condition("incapacitado", "incurable-condition", { incurable: true }),
    );

    const penalty = advanceRegeneration(state, "hero-1");
    expect(penalty.removedPenaltyIds).toEqual(["incurable-penalty"]);
    expect(penalty.removedConditionIds).toEqual([]);

    const conditionResult = advanceRegeneration(penalty.state, "hero-1");
    expect(conditionResult.removedConditionIds).toEqual([
      "incurable-condition",
    ]);
    expect(conditionResult.state.participants["hero-1"].damage).toBe(0);
  });

  it("recovers up to two worst-first conditions per round at rank 20", () => {
    let state = register(createSessionState(), "hero-1", {
      ...profile,
      rank: 20,
    });
    state = addCondition(state, condition("tonto", "damage-tonto"));
    state = addCondition(state, condition("abatido", "damage-abatido"));
    state = addCondition(
      state,
      condition("incapacitado", "damage-incapacitado"),
    );

    const result = advanceRegeneration(state, "hero-1");

    expect(result.removedConditionIds).toEqual([
      "damage-incapacitado",
      "damage-abatido",
    ]);
    expect(result.state.participants["hero-1"].conditions).toEqual([
      condition("tonto", "damage-tonto"),
    ]);
  });

  it("leaves Incurable damage, dead states and objects untouched", () => {
    let state = register(createSessionState());
    state = addPenalty(state, "incurable-penalty", true);
    state = addCondition(
      state,
      condition("incapacitado", "incurable-condition", { incurable: true }),
    );
    const incurable = advanceRegeneration(state, "hero-1");
    expect(incurable.removedPenaltyIds).toEqual([]);
    expect(incurable.removedConditionIds).toEqual([]);
    expect(incurable.state.participants["hero-1"].regeneration).toMatchObject({
      penaltyProgress: 0,
      conditionProgress: 0,
    });

    let objectState = register(
      createSessionState(),
      "object-1",
      profile,
      "object",
    );
    objectState = addCondition(objectState, {
      ...condition("incapacitado", "object-condition"),
      participantId: "object-1",
    });
    const objectResult = advanceRegeneration(objectState, "object-1");
    expect(objectResult.removedConditionIds).toEqual([]);

    let dyingState = register(createSessionState(), "dying-1");
    dyingState = addCondition(dyingState, {
      ...condition("moribundo", "dying-condition"),
      participantId: "dying-1",
    });
    const dyingResult = advanceRegeneration(dyingState, "dying-1");
    expect(dyingResult.removedConditionIds).toEqual([]);
  });

  it("uses the normal one-unit-per-minute rate for rank 1 without Stamina", () => {
    let state = register(
      createSessionState(),
      "hero-1",
      { ...profile, rank: 1 },
      "character",
      ["VIG"],
    );
    state = addPenalty(state, "damage-penalty-1");

    for (let tick = 0; tick < 9; tick += 1) {
      state = advanceRegeneration(state, "hero-1").state;
    }
    expect(state.participants["hero-1"].temporaryModifiers).toHaveLength(1);

    const result = advanceRegeneration(state, "hero-1");
    expect(result.removedPenaltyIds).toEqual(["damage-penalty-1"]);
  });

  it("resets unused progress and preserves numeric damage and unrelated state", () => {
    let state = register(createSessionState());
    state = applySessionEvent(state, {
      type: "record-damage",
      participantId: "hero-1",
      amount: 4,
    }).state;
    state = addCondition(state, {
      ...condition("hindered", "unrelated-condition"),
      source: "power:affliction",
    });

    const result = advanceRegeneration(state, "hero-1");
    expect(result.removedPenaltyIds).toEqual([]);
    expect(result.removedConditionIds).toEqual([]);
    expect(result.state.participants["hero-1"]).toMatchObject({
      damage: 4,
      conditions: [expect.objectContaining({ id: "unrelated-condition" })],
      regeneration: { penaltyProgress: 0, conditionProgress: 0 },
    });
  });

  it("fails closed when a sourced Regeneration has no source access", () => {
    let state = register(createSessionState(), "hero-1", {
      ...profile,
      source: "sangue",
    });
    state = addPenalty(state, "source-penalty");

    const result = advanceRegeneration(state, "hero-1");

    expect(result.phase).toBe("source-unavailable");
    expect(result.changed).toBe(false);
    expect(result.state).toBe(state);
    expect(result.state.participants["hero-1"].regeneration).toMatchObject({
      source: "sangue",
      sourceAvailable: false,
      penaltyProgress: 0,
      conditionProgress: 0,
    });
    expect(result.state.participants["hero-1"].temporaryModifiers).toHaveLength(
      1,
    );
  });

  it("toggles sourced access through a session event without changing progress", () => {
    let state = register(createSessionState(), "hero-1", {
      ...profile,
      source: "eletricidade",
    });
    state = addPenalty(state, "source-penalty");

    const unavailable = advanceRegeneration(state, "hero-1");
    const opened = applySessionEvent(unavailable.state, {
      type: "set-regeneration-source",
      participantId: "hero-1",
      available: true,
    });

    expect(opened.changed).toBe(true);
    expect(opened.state.participants["hero-1"].regeneration).toMatchObject({
      source: "eletricidade",
      sourceAvailable: true,
      penaltyProgress: 0,
      conditionProgress: 0,
    });
    expect(advanceRegeneration(opened.state, "hero-1").phase).toBe("penalty");
  });

  it("treats a sourced legacy snapshot without an access flag as unavailable", () => {
    const state = register(createSessionState(), "hero-1", {
      ...profile,
      source: "luz solar",
    });
    const regeneration = state.participants["hero-1"].regeneration;
    if (regeneration === undefined) throw new Error("regeneration missing");
    const { sourceAvailable: _sourceAvailable, ...legacyRegeneration } =
      regeneration;
    const legacyState: SessionState = {
      participants: {
        ...state.participants,
        "hero-1": {
          ...state.participants["hero-1"],
          regeneration: legacyRegeneration,
        },
      },
    };

    const result = advanceRegeneration(legacyState, "hero-1");

    expect(result.phase).toBe("source-unavailable");
    expect(result.changed).toBe(false);
  });
});
