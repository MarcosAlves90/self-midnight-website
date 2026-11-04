import { describe, expect, it } from "vitest";

import { applySessionEvent, createSessionState } from "../../session-state";
import { executeExtraEffortStrength } from "./execute-extra-effort-strength";
import type { SessionState } from "../../session-state";
import type { ExtraEffortStrengthRequest } from "./types";

function sessionWithHero(): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "record-damage",
    participantId: "hero-1",
    amount: 1,
  }).state;
}

const request: ExtraEffortStrengthRequest = {
  participantId: "hero-1",
  turnKey: "round-1:hero-1",
  currentRank: -1,
};

describe("executeExtraEffortStrength", () => {
  it("raises a negative strength rank by one until the next turn", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    const result = executeExtraEffortStrength(session, request);

    expect(result.request).toBe(request);
    expect(result.currentRank).toBe(-1);
    expect(result.effectiveRank).toBe(0);
    expect(result.expires).toBe("start-of-next-turn");
    expect(result.event).toEqual({
      type: "use-extra-effort",
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      benefit: "strength",
    });
    expect(result.session.participants["hero-1"].extraEffort).toEqual({
      usedTurnKey: "round-1:hero-1",
      pendingFatigue: 1,
    });
    expect(session).toEqual(before);
  });

  it("raises a non-negative strength rank by one", () => {
    const result = executeExtraEffortStrength(sessionWithHero(), {
      ...request,
      currentRank: 8,
    });

    expect(result.effectiveRank).toBe(9);
  });

  it("rejects fractional or non-finite ranks before consuming effort", () => {
    for (const currentRank of [1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const session = sessionWithHero();
      const before = structuredClone(session);

      expect(() =>
        executeExtraEffortStrength(session, {
          ...request,
          currentRank,
        } as unknown as ExtraEffortStrengthRequest),
      ).toThrow("extra-effort strength rank must be an integer");
      expect(session).toEqual(before);
    }
  });

  it("rejects a second strength benefit in the same turn", () => {
    const first = executeExtraEffortStrength(sessionWithHero(), request);
    const before = structuredClone(first.session);

    expect(() => executeExtraEffortStrength(first.session, request)).toThrow(
      "extra effort already used this turn",
    );
    expect(first.session).toEqual(before);
  });

  it("rejects a missing participant without mutating the session", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortStrength(session, {
        ...request,
        participantId: "missing",
      }),
    ).toThrow("participant must exist");
    expect(session).toEqual(before);
  });
});
