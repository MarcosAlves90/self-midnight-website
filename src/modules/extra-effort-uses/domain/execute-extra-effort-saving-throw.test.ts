import { describe, expect, it, vi } from "vitest";

import type { SavingThrowRequest } from "../../combat-resolution";
import { applySessionEvent, createSessionState } from "../../session-state";
import type { SessionState } from "../../session-state";
import { executeExtraEffortSavingThrow } from "./execute-extra-effort-saving-throw";
import type { ExtraEffortSavingThrowRequest } from "./types";

const savingThrow: SavingThrowRequest = {
  attackerId: "villain-1",
  targetId: "hero-1",
  effectId: "stun-1",
  save: "fortitude",
  modifiers: [{ label: "Fortitude", value: 2 }],
  difficulty: { label: "CD", value: 15, kind: "cd" },
};

const request: ExtraEffortSavingThrowRequest = {
  extraEffort: {
    participantId: "hero-1",
    turnKey: "round-1:hero-1",
    checkKind: "salvamento",
    mode: "circumstance",
  },
  savingThrow,
};

function sessionWithHero(): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "record-damage",
    participantId: "hero-1",
    amount: 1,
  }).state;
}

describe("executeExtraEffortSavingThrow", () => {
  it("adds the extra-effort bonus to the saving throw", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    const result = executeExtraEffortSavingThrow(session, request, () => 11);

    expect(result.resolution.request.modifiers).toEqual([
      { label: "Fortitude", value: 2 },
      { label: "Esforço extra", value: 2 },
    ]);
    expect(result.resolution.check.total).toBe(15);
    expect(result.resolution.outcome).toBe("resisted");
    expect(
      result.session.participants["hero-1"].extraEffort.pendingFatigue,
    ).toBe(1);
    expect(session).toEqual(before);
    expect(request.savingThrow.modifiers).toEqual([
      { label: "Fortitude", value: 2 },
    ]);
  });

  it("rejects a participant/target mismatch before consuming effort", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);
    const roller = vi.fn(() => 11);

    expect(() =>
      executeExtraEffortSavingThrow(
        session,
        {
          ...request,
          extraEffort: { ...request.extraEffort, participantId: "hero-2" },
        },
        roller,
      ),
    ).toThrow("extra-effort saving throw participant must match target");
    expect(roller).not.toHaveBeenCalled();
    expect(session).toEqual(before);
  });

  it("rejects a repeated effort use before rolling", () => {
    const first = executeExtraEffortSavingThrow(
      sessionWithHero(),
      request,
      () => 11,
    );
    const roller = vi.fn(() => 20);
    const before = structuredClone(first.session);

    expect(() =>
      executeExtraEffortSavingThrow(first.session, request, roller),
    ).toThrow("extra effort already used this turn");
    expect(roller).not.toHaveBeenCalled();
    expect(first.session).toEqual(before);
  });

  it("does not expose session consumption when the roller fails", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortSavingThrow(session, request, () => {
        throw new Error("roller failed");
      }),
    ).toThrow("roller failed");
    expect(session).toEqual(before);
  });
});
