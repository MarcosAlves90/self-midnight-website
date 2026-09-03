import { describe, expect, it } from "vitest";

import { applySessionEvent, createSessionState } from "../../session-state";
import { executeExtraEffortSpeed } from "./execute-extra-effort-speed";
import type { SessionState } from "../../session-state";
import type { ExtraEffortSpeedRequest } from "./types";

function sessionWithHero(): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "record-damage",
    participantId: "hero-1",
    amount: 1,
  }).state;
}

const request: ExtraEffortSpeedRequest = {
  participantId: "hero-1",
  turnKey: "round-1:hero-1",
  currentRank: 6,
};

describe("executeExtraEffortSpeed", () => {
  it("raises the speed rank by one until the next turn", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    const result = executeExtraEffortSpeed(session, request);

    expect(result.request).toBe(request);
    expect(result.currentRank).toBe(6);
    expect(result.effectiveRank).toBe(7);
    expect(result.expires).toBe("start-of-next-turn");
    expect(result.event).toEqual({
      type: "use-extra-effort",
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      benefit: "speed",
    });
    expect(result.session.participants["hero-1"].extraEffort).toEqual({
      usedTurnKey: "round-1:hero-1",
      pendingFatigue: 1,
    });
    expect(session).toEqual(before);
  });

  it("allows rank zero", () => {
    const result = executeExtraEffortSpeed(sessionWithHero(), {
      ...request,
      currentRank: 0,
    });

    expect(result.effectiveRank).toBe(1);
  });

  it("rejects a negative or fractional rank before consuming effort", () => {
    for (const currentRank of [-1, 1.5]) {
      const session = sessionWithHero();
      const before = structuredClone(session);

      expect(() =>
        executeExtraEffortSpeed(session, {
          ...request,
          currentRank,
        } as unknown as ExtraEffortSpeedRequest),
      ).toThrow("extra-effort speed rank must be a non-negative integer");
      expect(session).toEqual(before);
    }
  });

  it("rejects a second speed benefit in the same turn", () => {
    const first = executeExtraEffortSpeed(sessionWithHero(), request);
    const before = structuredClone(first.session);

    expect(() => executeExtraEffortSpeed(first.session, request)).toThrow(
      "extra effort already used this turn",
    );
    expect(first.session).toEqual(before);
  });

  it("rejects a missing participant without mutating the session", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortSpeed(session, {
        ...request,
        participantId: "missing",
      }),
    ).toThrow("participant must exist");
    expect(session).toEqual(before);
  });
});
