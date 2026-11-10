import { describe, expect, it, vi } from "vitest";

import { resolveCheck } from "../../check-resolution";
import { applySessionEvent, createSessionState } from "../../session-state";
import { executeExtraEffortReroll } from "./execute-extra-effort-reroll";
import type { SessionState } from "../../session-state";
import type { ExtraEffortRerollRequest } from "./types";

const previous = resolveCheck({
  kind: "pericia",
  d20: 4,
  modifiers: [{ label: "Perícia", value: 5 }],
  target: { label: "CD", value: 15, kind: "cd" },
});

function sessionWithHero(): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "record-damage",
    participantId: "hero-1",
    amount: 1,
  }).state;
}

const request: ExtraEffortRerollRequest = {
  participantId: "hero-1",
  turnKey: "round-1:hero-1",
  previous,
};

describe("executeExtraEffortReroll", () => {
  it("rerolls once and records pending fatigue without spending a hero point", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    const result = executeExtraEffortReroll(session, request, () => 18);

    expect(result.request).toBe(request);
    expect(result.rerolledD20).toBe(18);
    expect(result.reroll.request.previous).toBe(previous);
    expect(result.reroll.result.total).toBe(23);
    expect(result.session.participants["hero-1"]).toMatchObject({
      damage: 1,
      fatigue: 0,
      heroPoints: 1,
      extraEffort: {
        usedTurnKey: "round-1:hero-1",
        pendingFatigue: 1,
      },
    });
    expect(result.event).toEqual({
      type: "use-extra-effort",
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      benefit: "reroll",
    });
    expect(session).toEqual(before);
  });

  it("rejects a second reroll benefit in the same turn before rolling", () => {
    const first = executeExtraEffortReroll(
      sessionWithHero(),
      request,
      () => 18,
    );
    const roller = vi.fn(() => 20);
    const before = structuredClone(first.session);

    expect(() =>
      executeExtraEffortReroll(
        first.session,
        {
          ...request,
          previous: first.reroll.result,
        },
        roller,
      ),
    ).toThrow("extra effort already used this turn");
    expect(roller).not.toHaveBeenCalled();
    expect(first.session).toEqual(before);
  });

  it("does not expose session consumption when the roller fails", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortReroll(session, request, () => {
        throw new Error("roller failed");
      }),
    ).toThrow("roller failed");
    expect(session).toEqual(before);
  });

  it("does not expose session consumption when the previous result is invalid", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortReroll(
        session,
        { ...request, previous: null as never },
        () => 18,
      ),
    ).toThrow("reroll previous result must be an object");
    expect(session).toEqual(before);
  });

  it("rejects an unknown participant before consulting the roller", () => {
    const session = createSessionState();
    const roller = vi.fn(() => 18);

    expect(() =>
      executeExtraEffortReroll(
        session,
        { ...request, participantId: "missing" },
        roller,
      ),
    ).toThrow("participant must exist");
    expect(roller).not.toHaveBeenCalled();
  });
});
