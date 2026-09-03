import { describe, expect, it } from "vitest";

import { executeHeroPointRecovery } from "./execute-hero-point-recovery";
import type { SessionState } from "../../session-state";
import type { HeroPointRecoveryRequest } from "./types";

function sessionWithCondition(
  conditionId: string,
  heroPoints = 1,
): SessionState {
  return {
    participants: {
      "hero-1": {
        conditions: [
          {
            id: "condition-1",
            participantId: "hero-1",
            conditionId,
            label: conditionId,
            components: ["action"],
            source: "power-1",
          },
        ],
        damage: 2,
        fatigue: 1,
        heroPoints,
        extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
        temporaryModifiers: [],
      },
    },
  };
}

const request: HeroPointRecoveryRequest = {
  participantId: "hero-1",
  conditionInstanceId: "condition-1",
};

describe("executeHeroPointRecovery", () => {
  it.each(["tonto", "fatigado", "atordoado"])(
    "removes the recoverable condition %s and spends one point",
    (conditionId) => {
      const session = sessionWithCondition(conditionId);

      const result = executeHeroPointRecovery(session, request);

      expect(result.recoveredCondition.conditionId).toBe(conditionId);
      expect(result.session.participants["hero-1"]).toMatchObject({
        damage: 2,
        fatigue: 1,
        heroPoints: 0,
        conditions: [],
      });
      expect(result.events).toEqual([
        {
          type: "spend-hero-point",
          participantId: "hero-1",
          purpose: "recovery",
        },
        {
          type: "remove-condition",
          participantId: "hero-1",
          conditionInstanceId: "condition-1",
        },
      ]);
    },
  );

  it("rejects exhausted because its downgrade is a separate operation", () => {
    const session = sessionWithCondition("exausto");

    expect(() => executeHeroPointRecovery(session, request)).toThrow(
      "hero point recovery condition is not directly removable",
    );
    expect(session.participants["hero-1"].heroPoints).toBe(1);
    expect(session.participants["hero-1"].conditions).toHaveLength(1);
  });

  it("rejects a missing condition without spending a point", () => {
    const session = sessionWithCondition("tonto");

    expect(() =>
      executeHeroPointRecovery(session, {
        ...request,
        conditionInstanceId: "missing",
      }),
    ).toThrow("condition instance must exist for recovery");
    expect(session.participants["hero-1"].heroPoints).toBe(1);
  });

  it("rejects an empty balance before changing the condition", () => {
    const session = sessionWithCondition("tonto", 0);

    expect(() => executeHeroPointRecovery(session, request)).toThrow(
      "hero points balance is empty",
    );
    expect(session.participants["hero-1"].conditions).toHaveLength(1);
  });

  it("preserves the input state and recovered condition", () => {
    const session = sessionWithCondition("tonto");
    const before = structuredClone(session);

    const result = executeHeroPointRecovery(session, request);

    expect(session).toEqual(before);
    expect(result.recoveredCondition).not.toBe(
      session.participants["hero-1"].conditions[0],
    );
  });

  it("normalizes a legacy participant without mutating it", () => {
    const session = sessionWithCondition("tonto");
    delete (session.participants["hero-1"] as Partial<
      SessionState["participants"][string]
    >).heroPoints;

    const result = executeHeroPointRecovery(session, request);

    expect(result.session.participants["hero-1"].heroPoints).toBe(0);
    expect(session.participants["hero-1"]).not.toHaveProperty("heroPoints");
  });
});
