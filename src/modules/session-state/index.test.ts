import { describe, expect, it } from "vitest";

import {
  advanceConditionDurations,
  applySessionEvent,
  createSessionState,
} from ".";
import type {
  ConditionInstance,
  ConditionDuration,
  ExtraEffortBenefit,
  ExtraEffortState,
  HeroPointPurpose,
  SessionEvent,
  SessionState,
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

    const applied = applySessionEvent(state, event);
    const advanced = advanceConditionDurations(applied.state);

    expect(advanced.participants["hero-1"].conditions).toEqual([
      { ...condition, duration: { kind: "rounds", remaining: 1 } },
    ]);
    expect({ purpose, benefit, extraEffort }).toEqual({
      purpose: "inspiration",
      benefit: "bonus",
      extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
    });
  });
});
