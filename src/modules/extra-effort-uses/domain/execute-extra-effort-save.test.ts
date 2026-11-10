import { describe, expect, it, vi } from "vitest";

import { resolveSavingThrow } from "../../combat-resolution";
import { applySessionEvent, createSessionState } from "../../session-state";
import { executeExtraEffortSave } from "./execute-extra-effort-save";
import type { SessionState } from "../../session-state";
import type { ExtraEffortSaveRequest } from "./types";

const savingThrow = {
  attackerId: "villain-1",
  targetId: "hero-1",
  effectId: "stun-1",
  save: "fortitude" as const,
  modifiers: [{ label: "Fortitude", value: 5 }],
  difficulty: { label: "CD", value: 15, kind: "cd" as const },
};

function sessionWithHero(): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "record-damage",
    participantId: "hero-1",
    amount: 1,
  }).state;
}

const request: ExtraEffortSaveRequest = {
  participantId: "hero-1",
  turnKey: "round-1:hero-1",
  savingThrow,
};

describe("executeExtraEffortSave", () => {
  it.each([
    [20, "resisted"],
    [1, "failed"],
  ] as const)(
    "resolves a %s additional save without an action",
    (d20, outcome) => {
      const session = sessionWithHero();
      const before = structuredClone(session);

      const result = executeExtraEffortSave(session, request, () => d20);

      expect(result.request).toBe(request);
      expect(result.resolution.outcome).toBe(outcome);
      expect(result.resolution.check.request.d20).toBe(d20);
      expect(result.session.participants["hero-1"].extraEffort).toEqual({
        usedTurnKey: "round-1:hero-1",
        pendingFatigue: 1,
      });
      expect("encounter" in result).toBe(false);
      expect(session).toEqual(before);
    },
  );

  it("rejects a second save benefit in the same turn before rolling", () => {
    const first = executeExtraEffortSave(sessionWithHero(), request, () => 12);
    const roller = vi.fn(() => 20);
    const before = structuredClone(first.session);

    expect(() =>
      executeExtraEffortSave(first.session, request, roller),
    ).toThrow("extra effort already used this turn");
    expect(roller).not.toHaveBeenCalled();
    expect(first.session).toEqual(before);
  });

  it("does not expose consumption when the roller fails", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortSave(session, request, () => {
        throw new Error("roller failed");
      }),
    ).toThrow("roller failed");
    expect(session).toEqual(before);
  });

  it("requires the effort participant to be the saving throw target", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortSave(session, {
        ...request,
        participantId: "hero-2",
      }),
    ).toThrow("extra-effort save participant must match saving throw target");
    expect(session).toEqual(before);
  });

  it("rejects an absent participant before rolling", () => {
    const session = sessionWithHero();
    const roller = vi.fn(() => 20);
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortSave(
        session,
        {
          ...request,
          participantId: "missing",
          savingThrow: { ...savingThrow, targetId: "missing" },
        },
        roller,
      ),
    ).toThrow("participant must exist");
    expect(roller).not.toHaveBeenCalled();
    expect(session).toEqual(before);
  });

  it("rejects an invalid saving throw without consuming effort", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortSave(session, {
        ...request,
        savingThrow: {
          ...savingThrow,
          difficulty: { label: "CD", value: 15, kind: "defesa" },
        },
      } as unknown as ExtraEffortSaveRequest),
    ).toThrow("saving throw difficulty must be a cd");
    expect(session).toEqual(before);
  });
});
