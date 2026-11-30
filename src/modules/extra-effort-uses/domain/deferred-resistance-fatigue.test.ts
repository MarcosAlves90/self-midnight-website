import { describe, expect, it } from "vitest";
import {
  releaseDeferredResistanceFatigue,
  startDeferredResistanceFatigue,
} from "./deferred-resistance-fatigue";

const force = "power:fixture:effect:affliction";
const other = "power:second:effect:affliction";
const deferred = { source: force, due: false };
const control = { source: force, conditionId: "Controlada" };

describe("fatigue after resisting control", () => {
  it("does not apply before the next own turn even if the first resistance succeeded", () => {
    const released = releaseDeferredResistanceFatigue([deferred], []);
    expect(released).toEqual({ remaining: [deferred], applied: 0 });
    expect(startDeferredResistanceFatigue(released.remaining, [], false)).toEqual({
      remaining: [], applied: 1, recovered: 0,
    });
  });

  it("waits until the original Compelled/Controlled cause ends, not a different cause", () => {
    const atStart = startDeferredResistanceFatigue([deferred], [control], false);
    expect(atStart).toEqual({ remaining: [{ ...deferred, due: true }], applied: 0, recovered: 0 });
    expect(releaseDeferredResistanceFatigue(atStart.remaining, [
      { source: force, conditionId: "Compulsão" },
    ]).applied).toBe(0);
    expect(releaseDeferredResistanceFatigue(atStart.remaining, [
      { ...control, source: other },
    ])).toEqual({ remaining: [], applied: 1 });
  });

  it("covers one new obligation, never uses a point again for a past turn", () => {
    const old = { ...deferred, due: true };
    const first = startDeferredResistanceFatigue([old, deferred], [control], true);
    expect(first).toEqual({ remaining: [old], applied: 0, recovered: 1 });
    expect(startDeferredResistanceFatigue(first.remaining, [control], true))
      .toEqual({ remaining: [old], applied: 0, recovered: 0 });
  });
});
