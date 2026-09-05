import { describe, expect, it } from "vitest";

import {
  advanceConditionDurations,
  advanceSessionDurations,
  advanceSessionTurnDurations,
  applySessionEvent,
  collectTemporaryModifiers,
  createSessionState,
  endSessionScene,
  recoverSessionState,
} from ".";
import { getSessionAwareness, wakeSessionParticipant } from ".";
import { INCAPACITATING_CONDITION_IDS, isIncapacitatingCondition } from ".";
import type {
  CheckKind,
  ConditionInstance,
  ConditionDuration,
  ExtraEffortBenefit,
  ExtraEffortState,
  HeroPointPurpose,
  SessionEvent,
  SessionState,
  SessionAwareness,
  SessionWakeReason,
  TemporaryModifier,
  WakeSessionParticipantRequest,
} from ".";

describe("session state public barrel", () => {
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
