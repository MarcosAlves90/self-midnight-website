import { describe, expect, it } from "vitest";

import {
  advanceConditionDurations,
  advanceSessionDurations,
  advanceSessionTurnDurations,
  ATTACK_DISABLED_CONDITION_IDS,
  ATTACK_IMPAIRED_CONDITION_IDS,
  applySessionEvent,
  collectSessionAttackAbilityModifiers,
  collectSessionAttackModifiers,
  collectSessionConditionModifiers,
  collectTemporaryModifiers,
  createSessionState,
  getSessionCheckRestriction,
  endSessionScene,
  recoverSessionFatigue,
  recoverSessionState,
} from ".";
import { getSessionAwareness, wakeSessionParticipant } from ".";
import {
  BOUND_CONDITION_IDS,
  DEBILITATED_CONDITION_IDS,
  DAZED_CONDITION_IDS,
  DEFENSELESS_CONDITION_IDS,
  DISABLED_CONDITION_IDS,
  EXHAUSTED_CONDITION_IDS,
  FATIGUED_CONDITION_IDS,
  FIGHTING_DISABLED_CONDITION_IDS,
  FIGHTING_IMPAIRED_CONDITION_IDS,
  HINDERED_CONDITION_IDS,
  IMMOBILE_CONDITION_IDS,
  INCAPACITATING_CONDITION_IDS,
  PRONE_CONDITION_IDS,
  PARALYZED_CONDITION_IDS,
  PERCEPTION_DISABLED_CONDITION_IDS,
  PERCEPTION_IMPAIRED_CONDITION_IDS,
  RESTRAINED_CONDITION_IDS,
  STUNNED_CONDITION_IDS,
  SURPRISED_CONDITION_IDS,
  UNAWARE_CONDITION_IDS,
  VULNERABLE_CONDITION_IDS,
  collectSessionAttackConditionModifiers,
  getSessionMovementRestriction,
  getDebilitatedAbilityId,
  getSessionDebilitatedAbilityIds,
  isBoundCondition,
  isDebilitatedCondition,
  isDazedCondition,
  isDefenselessCondition,
  isDisabledCondition,
  isAttackDisabledCondition,
  isAttackImpairedCondition,
  isExhaustedCondition,
  isFatiguedCondition,
  isFightingDisabledCondition,
  isFightingImpairedCondition,
  isHinderedCondition,
  isImmobileCondition,
  isIncapacitatingCondition,
  isParalyzedCondition,
  isSurprisedCondition,
  isProneCondition,
  isPerceptionDisabledCondition,
  isPerceptionImpairedCondition,
  isRestrainedCondition,
  isStunnedCondition,
  isUnawareCondition,
  isVulnerableCondition,
} from ".";
import type {
  CheckKind,
  ConditionInstance,
  ConditionDuration,
  ExtraEffortBenefit,
  ExtraEffortState,
  HeroPointPurpose,
  SessionEvent,
  SessionMovementRestriction,
  SessionState,
  SessionRestRecoveryRequest,
  SessionAwareness,
  DebilitatedAbilityId,
  SessionWakeReason,
  TemporaryModifier,
  WakeSessionParticipantRequest,
} from ".";

describe("session state public barrel", () => {
  it("exposes movement restriction projection through the public barrel", () => {
    const restriction: SessionMovementRestriction = "normal";

    expect(restriction).toBe("normal");
    expect(getSessionMovementRestriction).toBeTypeOf("function");
    expect(isHinderedCondition("impedido")).toBe(true);
    expect(isImmobileCondition("imovel")).toBe(true);
    expect(HINDERED_CONDITION_IDS).toContain("impedido");
    expect(IMMOBILE_CONDITION_IDS).toContain("imovel");
  });

  it("exposes the surprised condition catalog and predicate", () => {
    expect(SURPRISED_CONDITION_IDS).toEqual(["surpreso", "surprised"]);
    expect(isSurprisedCondition).toBeTypeOf("function");
    expect(isSurprisedCondition("surpreso")).toBe(true);
    expect(isSurprisedCondition("surprised")).toBe(true);
  });

  it("exposes the active defense condition catalogs and predicates", () => {
    expect(DEFENSELESS_CONDITION_IDS).toEqual(["indefeso", "defenseless"]);
    expect(isDefenselessCondition).toBeTypeOf("function");
    expect(isDefenselessCondition("indefeso")).toBe(true);
    expect(isDefenselessCondition("defenseless")).toBe(true);
    expect(VULNERABLE_CONDITION_IDS).toEqual(["vulneravel", "vulnerable", "blind", "cego"]);
    expect(isVulnerableCondition).toBeTypeOf("function");
    expect(isVulnerableCondition("vulneravel")).toBe(true);
    expect(isVulnerableCondition("vulnerable")).toBe(true);
  });

  it("exposes the action condition catalogs and predicates", () => {
    expect(DAZED_CONDITION_IDS).toEqual([
      "tonto",
      "dazed",
      "abatido",
      "staggered",
    ]);
    expect(isDazedCondition).toBeTypeOf("function");
    expect(isDazedCondition("dazed")).toBe(true);
    expect(STUNNED_CONDITION_IDS).toEqual(["atordoado", "stunned"]);
    expect(isStunnedCondition).toBeTypeOf("function");
    expect(isStunnedCondition("stunned")).toBe(true);
    expect(PARALYZED_CONDITION_IDS).toEqual(["paralisado", "paralyzed"]);
    expect(isParalyzedCondition).toBeTypeOf("function");
    expect(isParalyzedCondition("paralyzed")).toBe(true);
  });

  it("exposes the Disabled condition catalog and predicate", () => {
    expect(DISABLED_CONDITION_IDS).toEqual(["disabled", "desabilitado"]);
    expect(isDisabledCondition).toBeTypeOf("function");
    expect(isDisabledCondition("disabled")).toBe(true);
  });

  it("exposes the Debilitated ability catalog and projection helpers", () => {
    const ability: DebilitatedAbilityId = "VIG";

    expect(DEBILITATED_CONDITION_IDS).toEqual([
      "debilitated-strength",
      "debilitated-stamina",
      "debilitated-agility",
      "debilitated-dexterity",
      "debilitated-fighting",
      "debilitated-intellect",
      "debilitated-awareness",
      "debilitated-presence",
    ]);
    expect(getDebilitatedAbilityId("debilitated-stamina")).toBe(ability);
    expect(isDebilitatedCondition("debilitated-stamina")).toBe(true);
    expect(getSessionDebilitatedAbilityIds).toBeTypeOf("function");
  });

  it("exposes the attack-specific condition catalogs and predicates", () => {
    expect(ATTACK_DISABLED_CONDITION_IDS).toEqual(["attack-disabled"]);
    expect(isAttackDisabledCondition).toBeTypeOf("function");
    expect(isAttackDisabledCondition("attack-disabled")).toBe(true);
    expect(ATTACK_IMPAIRED_CONDITION_IDS).toEqual(["attack-impaired"]);
    expect(isAttackImpairedCondition).toBeTypeOf("function");
    expect(isAttackImpairedCondition("attack-impaired")).toBe(true);
    expect(collectSessionConditionModifiers).toBeTypeOf("function");
    expect(collectSessionAttackAbilityModifiers).toBeTypeOf("function");
    expect(collectSessionAttackModifiers).toBeTypeOf("function");
    expect(getSessionCheckRestriction).toBeTypeOf("function");
  });

  it("exposes the Fighting and Perception condition scopes", () => {
    expect(FIGHTING_DISABLED_CONDITION_IDS).toEqual(["fighting-disabled"]);
    expect(FIGHTING_IMPAIRED_CONDITION_IDS).toEqual(["fighting-impaired"]);
    expect(PERCEPTION_DISABLED_CONDITION_IDS).toEqual(["perception-disabled"]);
    expect(PERCEPTION_IMPAIRED_CONDITION_IDS).toEqual(["perception-impaired"]);
    expect(isFightingDisabledCondition("fighting-disabled")).toBe(true);
    expect(isFightingImpairedCondition("fighting-impaired")).toBe(true);
    expect(isPerceptionDisabledCondition("perception-disabled")).toBe(true);
    expect(isPerceptionImpairedCondition("perception-impaired")).toBe(true);
  });

  it("exposes explicit fatigue recovery through the public barrel", () => {
    const request: SessionRestRecoveryRequest = {
      participantId: "hero-1",
      hours: 1,
      comfortable: true,
    };

    expect(recoverSessionFatigue).toBeTypeOf("function");
    expect(request).toEqual({
      participantId: "hero-1",
      hours: 1,
      comfortable: true,
    });
  });

  it("exposes the fatigue condition catalogs and predicates", () => {
    expect(FATIGUED_CONDITION_IDS).toEqual(["fatigado", "fatigued"]);
    expect(isFatiguedCondition).toBeTypeOf("function");
    expect(isFatiguedCondition("fatigued")).toBe(true);
    expect(EXHAUSTED_CONDITION_IDS).toEqual(["exausto", "exhausted"]);
    expect(isExhaustedCondition).toBeTypeOf("function");
    expect(isExhaustedCondition("exhausted")).toBe(true);
  });

  it("exposes the Bound condition catalog and predicate", () => {
    expect(BOUND_CONDITION_IDS).toEqual(["bound"]);
    expect(isBoundCondition).toBeTypeOf("function");
    expect(isBoundCondition("bound")).toBe(true);
    expect(IMMOBILE_CONDITION_IDS).toContain("bound");
  });

  it("exposes the Prone condition catalog and attack projection", () => {
    expect(PRONE_CONDITION_IDS).toEqual(["caido", "prone"]);
    expect(isProneCondition).toBeTypeOf("function");
    expect(isProneCondition("caido")).toBe(true);
    expect(isProneCondition("prone")).toBe(true);
    expect(collectSessionAttackConditionModifiers).toBeTypeOf("function");
  });

  it("exposes the Unaware condition catalog and predicate", () => {
    expect(UNAWARE_CONDITION_IDS).toEqual(["unaware", "desatento"]);
    expect(isUnawareCondition).toBeTypeOf("function");
    expect(isUnawareCondition("unaware")).toBe(true);
  });

  it("exposes the Restrained condition catalog and predicate", () => {
    expect(RESTRAINED_CONDITION_IDS).toEqual(["restrained"]);
    expect(isRestrainedCondition).toBeTypeOf("function");
    expect(isRestrainedCondition("restrained")).toBe(true);
  });

  it("exposes the domain functions and public types", () => {
    const duration: ConditionDuration = { kind: "rounds", remaining: 2 };
    const purpose: HeroPointPurpose = "inspiration";
    const benefit: ExtraEffortBenefit = "bonus";
    const extraEffort: ExtraEffortState = {
      usedTurnKey: null,
      pendingFatigue: 0,
    };
    const awareness: SessionAwareness = "aware";
    const wakeReason: SessionWakeReason = "sudden-movement";
    const wakeRequest: WakeSessionParticipantRequest = {
      participantId: "hero-1",
      reason: wakeReason,
    };
    expect(getSessionAwareness(createSessionState(), "hero-1")).toBe("aware");
    expect(wakeSessionParticipant).toBeTypeOf("function");
    expect(INCAPACITATING_CONDITION_IDS).toEqual([
      "incapacitado",
      "incapacitated",
      "moribundo",
      "dying",
      "morto",
      "dead",
    ]);
    expect(isIncapacitatingCondition("incapacitado")).toBe(true);
    const condition: ConditionInstance = {
      id: "condition-instance-1",
      participantId: "hero-1",
      conditionId: "stunned",
      label: "Atordoado",
      components: ["action"],
      duration,
    };
    const state: SessionState = createSessionState();
    const event: SessionEvent = {
      type: "apply-condition",
      condition,
    };
    const checkKind: CheckKind = "pericia";
    const temporaryModifier: TemporaryModifier = {
      id: "temporary-modifier-1",
      participantId: "hero-1",
      label: "Cobertura",
      value: 2,
      appliesTo: [checkKind],
    };

    const applied = applySessionEvent(state, event);
    const withModifier = applySessionEvent(applied.state, {
      type: "apply-temporary-modifier",
      modifier: temporaryModifier,
    });
    const advanced = advanceConditionDurations(withModifier.state);
    const advancedSession = advanceSessionDurations(withModifier.state);
    const advancedTurn = advanceSessionTurnDurations(
      withModifier.state,
      "hero-1",
    );
    const endedScene = endSessionScene(advancedSession);
    const recovered = recoverSessionState(endedScene);

    expect(advanced.participants["hero-1"].conditions).toEqual([
      { ...condition, duration: { kind: "rounds", remaining: 1 } },
    ]);
    expect(collectTemporaryModifiers(advanced, "hero-1", checkKind)).toEqual([
      { label: "Cobertura", value: 2 },
    ]);
    expect(recovered.participants["hero-1"].temporaryModifiers).toEqual([
      temporaryModifier,
    ]);
    expect(advancedTurn.participants["hero-1"].conditions).toEqual([condition]);
    expect({ purpose, benefit, extraEffort, awareness, wakeRequest }).toEqual({
      purpose: "inspiration",
      benefit: "bonus",
      extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
      awareness: "aware",
      wakeRequest: {
        participantId: "hero-1",
        reason: "sudden-movement",
      },
    });
  });
});
