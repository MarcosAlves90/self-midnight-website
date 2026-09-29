import { describe, expect, it } from "vitest";

import { executeHeroPointRecovery } from "./execute-hero-point-recovery";
import {
  getSessionActionRestriction,
  getSessionMovementRestriction,
  type SessionState,
} from "../../session-state";
import type { HeroPointRecoveryRequest } from "./types";

function sessionWithCondition(
  conditionId: string,
  heroPoints = 1,
  kind?: "character" | "object",
): SessionState {
  return {
    participants: {
      "hero-1": {
        ...(kind === undefined ? {} : { kind }),
        conditions: [
          {
            id: "condition-1",
            participantId: "hero-1",
            conditionId,
            label: conditionId,
            components: ["action"],
            source: "power-1",
            duration: { kind: "rounds", remaining: 2 },
            stage: 2,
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
  it.each(["tonto", "dazed", "fatigado", "fatigued", "atordoado", "stunned"])(
    "removes the recoverable condition %s and spends one point",
    (conditionId) => {
      const session = sessionWithCondition(conditionId);

      const result = executeHeroPointRecovery(session, request);

      expect(result.mode).toBe("removed");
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

  it.each(["exausto", "exhausted"])(
    "downgrades %s to fatigued while preserving the instance payload",
    (conditionId) => {
      const session = sessionWithCondition(conditionId);

      const result = executeHeroPointRecovery(session, request);

      expect(result.mode).toBe("downgraded");
      expect(result.replacementCondition).toMatchObject({
        id: "condition-1",
        conditionId: "fatigado",
        label: "Fatigado",
        components: ["action"],
        source: "power-1",
        duration: { kind: "rounds", remaining: 2 },
        stage: 2,
      });
      expect(result.session.participants["hero-1"].conditions).toEqual([
        result.replacementCondition,
      ]);
      expect(result.session.participants["hero-1"].heroPoints).toBe(0);
      expect(result.events[2]).toEqual({
        type: "apply-condition",
        condition: result.replacementCondition,
      });
      expect(session.participants["hero-1"].conditions[0].conditionId).toBe(
        conditionId,
      );
    },
  );

  it.each([
    ["abatido", "impedido", "Impedido"],
    ["staggered", "hindered", "Hindered"],
  ] as const)(
    "downgrades composite condition %s to %s without losing Hindered",
    (conditionId, replacementConditionId, replacementLabel) => {
      const session = sessionWithCondition(conditionId);

      const result = executeHeroPointRecovery(session, request);

      expect(result.mode).toBe("downgraded");
      expect(result.replacementCondition).toMatchObject({
        id: "condition-1",
        conditionId: replacementConditionId,
        label: replacementLabel,
        components: ["action"],
        source: "power-1",
        duration: { kind: "rounds", remaining: 2 },
        stage: 2,
      });
      expect(result.session.participants["hero-1"].conditions).toEqual([
        result.replacementCondition,
      ]);
      expect(getSessionActionRestriction(result.session, "hero-1")).toBe(
        "none",
      );
      expect(getSessionMovementRestriction(result.session, "hero-1")).toBe(
        "hindered",
      );
      expect(result.session.participants["hero-1"].heroPoints).toBe(0);
      expect(session.participants["hero-1"].conditions[0].conditionId).toBe(
        conditionId,
      );
    },
  );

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

  it("rejects inanimate object participants without spending a point", () => {
    const session = sessionWithCondition("tonto", 1, "object");

    expect(() => executeHeroPointRecovery(session, request)).toThrow(
      "requires a character participant",
    );
    expect(session.participants["hero-1"].heroPoints).toBe(1);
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
    delete (
      session.participants["hero-1"] as Partial<
        SessionState["participants"][string]
      >
    ).heroPoints;

    const result = executeHeroPointRecovery(session, request);

    expect(result.session.participants["hero-1"].heroPoints).toBe(0);
    expect(session.participants["hero-1"]).not.toHaveProperty("heroPoints");
  });
});
