import { describe, expect, it } from "vitest";

import { applySessionEvent, createSessionState } from "../../session-state";
import { executeExtraEffortBonus } from "./execute-extra-effort-bonus";
import type { SessionState } from "../../session-state";
import type { ExtraEffortBonusRequest } from "./types";

function sessionWithHero(): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "record-damage",
    participantId: "hero-1",
    amount: 1,
  }).state;
}

const base = {
  participantId: "hero-1",
  turnKey: "round-1:hero-1",
  checkKind: "pericia" as const,
};

describe("executeExtraEffortBonus", () => {
  it.each([
    [
      { ...base, mode: "circumstance" as const },
      2,
    ],
    [
      { ...base, mode: "increase-bonus" as const, currentValue: 2 },
      3,
    ],
    [
      { ...base, mode: "reduce-penalty" as const, currentValue: -2 },
      2,
    ],
    [
      { ...base, mode: "reduce-penalty" as const, currentValue: -5 },
      3,
    ],
  ] satisfies ReadonlyArray<[ExtraEffortBonusRequest, number]>) (
    "returns the normative modifier delta for %o",
    (request, value) => {
      const session = sessionWithHero();
      const before = structuredClone(session);

      const result = executeExtraEffortBonus(session, request);

      expect(result.request).toBe(request);
      expect(result.modifier).toEqual({
        label: "Esforço extra",
        value,
      });
      expect(result.checkKind).toBe("pericia");
      expect(result.session.participants["hero-1"].extraEffort).toEqual({
        usedTurnKey: "round-1:hero-1",
        pendingFatigue: 1,
      });
      expect(session).toEqual(before);
    },
  );

  it("rejects a second bonus benefit in the same turn before changing state", () => {
    const first = executeExtraEffortBonus(sessionWithHero(), {
      ...base,
      mode: "circumstance",
    });
    const before = structuredClone(first.session);

    expect(() =>
      executeExtraEffortBonus(first.session, {
        ...base,
        mode: "circumstance",
      }),
    ).toThrow("extra effort already used this turn");
    expect(first.session).toEqual(before);
  });

  it.each([
    { ...base, mode: "increase-bonus" as const, currentValue: 3 },
    { ...base, mode: "reduce-penalty" as const, currentValue: -1 },
    { ...base, mode: "reduce-penalty" as const, currentValue: -4 },
  ])("rejects an incompatible current modifier %o", (request) => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortBonus(
        session,
        request as unknown as ExtraEffortBonusRequest,
      ),
    ).toThrow("extra effort bonus current value is incompatible");
    expect(session).toEqual(before);
  });

  it("rejects a missing participant and keeps the session unchanged", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortBonus(session, {
        ...base,
        participantId: "missing",
        mode: "circumstance",
      }),
    ).toThrow("participant must exist");
    expect(session).toEqual(before);
  });

  it("rejects an unknown mode before consuming effort", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortBonus(session, {
        ...base,
        mode: "unknown",
      } as unknown as ExtraEffortBonusRequest),
    ).toThrow("extra-effort bonus mode is invalid");
    expect(session).toEqual(before);
  });
});
