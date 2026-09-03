import { describe, expect, it, vi } from "vitest";

import { resolveCheck } from "../../check-resolution";
import { createSessionState } from "../../session-state";
import { executeHeroPointReroll } from "./execute-hero-point-reroll";
import type { SessionState } from "../../session-state";
import type { HeroPointRerollRequest } from "./types";

const previous = resolveCheck({
  kind: "pericia",
  d20: 4,
  modifiers: [{ label: "Perícia", value: 5 }],
  target: { label: "CD", value: 15, kind: "cd" },
});

function sessionWithHeroPoints(heroPoints = 1): SessionState {
  return {
    participants: {
      "hero-1": {
        conditions: [],
        damage: 0,
        fatigue: 0,
        heroPoints,
        extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
        temporaryModifiers: [],
      },
    },
  };
}

const request: HeroPointRerollRequest = {
  participantId: "hero-1",
  previous,
};

describe("executeHeroPointReroll", () => {
  it("rerolls and spends exactly one hero point", () => {
    const session = sessionWithHeroPoints(2);
    const result = executeHeroPointReroll(session, request, () => 18);

    expect(result.request).toBe(request);
    expect(result.reroll.request.previous).toBe(previous);
    expect(result.reroll.result.total).toBe(23);
    expect(result.session.participants["hero-1"].heroPoints).toBe(1);
    expect(result.event).toEqual({
      type: "spend-hero-point",
      participantId: "hero-1",
      purpose: "reroll",
    });
  });

  it("rejects an empty balance before consulting the roller", () => {
    const session = sessionWithHeroPoints(0);
    const roller = vi.fn(() => 18);

    expect(() => executeHeroPointReroll(session, request, roller)).toThrow(
      "hero points balance is empty",
    );
    expect(roller).not.toHaveBeenCalled();
    expect(session.participants["hero-1"].heroPoints).toBe(0);
  });

  it("rejects an unknown participant before consulting the roller", () => {
    const session = createSessionState();
    const roller = vi.fn(() => 18);

    expect(() =>
      executeHeroPointReroll(
        session,
        { ...request, participantId: "missing" },
        roller,
      ),
    ).toThrow("participant must exist");
    expect(roller).not.toHaveBeenCalled();
    expect(session).toEqual(createSessionState());
  });

  it("does not expose a consumed state when the reroll fails", () => {
    const session = sessionWithHeroPoints();
    const before = structuredClone(session);

    expect(() =>
      executeHeroPointReroll(session, request, () => {
        throw new Error("roller failed");
      }),
    ).toThrow("roller failed");

    expect(session).toEqual(before);
  });

  it("does not consume a point when the previous result is invalid", () => {
    const session = sessionWithHeroPoints();

    expect(() =>
      executeHeroPointReroll(
        session,
        { participantId: "hero-1", previous: null as never },
        () => 18,
      ),
    ).toThrow("reroll previous result must be an object");

    expect(session.participants["hero-1"].heroPoints).toBe(1);
  });

  it("normalizes a legacy participant without mutating the input", () => {
    const session: SessionState = {
      participants: {
        "hero-1": {
          conditions: [],
          damage: 0,
          fatigue: 0,
          extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
          temporaryModifiers: [],
        } as never,
      },
    };

    const result = executeHeroPointReroll(session, request, () => 18);

    expect(result.session.participants["hero-1"].heroPoints).toBe(0);
    expect(session.participants["hero-1"]).not.toHaveProperty("heroPoints");
  });
});
