import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { describe, expect, it } from "vitest";

import { advanceImmortalityClock, reconcileImmortalityReturns, scheduleNewImmortality } from "./immortality-scene";

const hero = "hero";
const alive = applySessionEvent(createSessionState(), {
  type: "register-participant", participantId: hero, kind: "character",
}).state;
const dead = applySessionEvent(alive, {
  type: "apply-condition", condition: {
    id: "death:1", participantId: hero, conditionId: "morto", label: "Morto",
    components: ["condition"], source: "gm-adjudication",
  },
}).state;
const available = { powerId: "owned:power", effectiveRank: 19, available: true, limited: false };
const clock = { round: 7, sceneSeconds: 18 };

describe("fictional scene advancement", () => {
  it("advances by six seconds per round without double-counting retries", () => {
    const next = advanceImmortalityClock(clock, { kind: "round", round: 8 });
    expect(next).toEqual({ round: 8, sceneSeconds: 24 });
    expect(advanceImmortalityClock(next, { kind: "round", round: 8 })).toBe(next);
    expect(advanceImmortalityClock(next, { kind: "outside-initiative", elapsedSeconds: 3600 }))
      .toEqual({ round: 8, sceneSeconds: 3624 });
  });

  it("rejects rewinds, fractional inputs, and arithmetic overflow", () => {
    expect(() => advanceImmortalityClock(clock, { kind: "round", round: 6 })).toThrow();
    expect(() => advanceImmortalityClock(clock, { kind: "outside-initiative", elapsedSeconds: 0.2 })).toThrow();
    expect(() => advanceImmortalityClock(clock, { kind: "round", round: Number.MAX_SAFE_INTEGER })).toThrow();
  });
});

describe("Immortality occurrence reconciliation", () => {
  it("schedules only on a new death and from an available verified purchase", () => {
    expect(scheduleNewImmortality(dead, dead, hero, available, clock)).toBeNull();
    expect(scheduleNewImmortality(alive, alive, hero, available, clock)).toBeNull();
    expect(scheduleNewImmortality(alive, dead, "toString", available, clock)).toBeNull();
    expect(scheduleNewImmortality(alive, dead, hero, null, clock)).toBeNull();
    expect(scheduleNewImmortality(alive, dead, hero, { ...available, available: false }, clock)).toBeNull();
    expect(scheduleNewImmortality(alive, dead, hero, { ...available, effectiveRank: 0 }, clock)).toBeNull();
    expect(scheduleNewImmortality(alive, dead, hero, available, clock)).toMatchObject({
      deathConditionId: "death:1", powerId: available.powerId, due: { dueSceneSeconds: 24 },
    });
  });

  it("keeps blocked valid records but discards stale and consumed ones", () => {
    const record = scheduleNewImmortality(alive, dead, hero, { ...available, limited: true }, clock)!;
    const cleared = { ...record, limitationPending: false };
    const ready = { ...advanceImmortalityClock(clock, { kind: "round", round: 8 }), atRoundStart: true };
    const stale = { ...record, deathConditionId: "death:old" };
    expect(reconcileImmortalityReturns(dead, [record, stale], ready, () => true).pending).toEqual([record]);
    expect(reconcileImmortalityReturns(dead, [cleared], ready, () => false).pending).toEqual([cleared]);
    const result = reconcileImmortalityReturns(dead, [cleared, cleared], ready, (_id, power) => power === available.powerId);
    expect(result.returned).toEqual([hero]);
    expect(result.pending).toEqual([]);
    expect(result.session.participants[hero].conditions).toEqual([]);
    expect(reconcileImmortalityReturns(result.session, [cleared], ready, () => true).returned).toEqual([]);
  });

  it("holds rank 20 until the next round rather than the next turn or scene-time jump", () => {
    const record = scheduleNewImmortality(alive, dead, hero, { ...available, effectiveRank: 20 }, clock)!;
    const timeOnly = { ...clock, sceneSeconds: 3600, atRoundStart: false };
    expect(reconcileImmortalityReturns(dead, [record], timeOnly, () => true).pending).toEqual([record]);
    expect(reconcileImmortalityReturns(dead, [record], { ...timeOnly, round: 8, atRoundStart: true }, () => true).returned)
      .toEqual([hero]);
  });
});
