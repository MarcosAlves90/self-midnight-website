import { describe, expect, it } from "vitest";

import { applySessionEvent, createSessionState } from "./session-state";
import {
  getSessionAttackRestriction,
  assertSessionAttackAllowed,
} from "./session-attack-restriction";

function sessionWithCondition(conditionId: string) {
  return applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: "condition-1",
      participantId: "hero-1",
      conditionId,
      label: conditionId,
      components: ["condition"],
    },
  }).state;
}

describe("session attack restriction", () => {
  it("blocks only close attacks for Debilitated Fighting", () => {
    const session = sessionWithCondition("debilitated-fighting");

    expect(getSessionAttackRestriction(session, "hero-1", "close")).toBe(
      "close-forbidden",
    );
    expect(getSessionAttackRestriction(session, "hero-1", "ranged")).toBe(
      "none",
    );
    expect(getSessionAttackRestriction(session, "hero-1", "other")).toBe(
      "none",
    );
  });

  it("keeps unrelated participants and abilities unrestricted", () => {
    const session = sessionWithCondition("debilitated-strength");

    expect(getSessionAttackRestriction(session, "hero-1", "close")).toBe(
      "none",
    );
    expect(getSessionAttackRestriction(session, "villain-1", "close")).toBe(
      "none",
    );
  });

  it("rejects a forbidden close attack without mutating the session", () => {
    const session = sessionWithCondition("debilitated-fighting");
    const before = structuredClone(session);

    expect(() =>
      assertSessionAttackAllowed(session, "hero-1", "close"),
    ).toThrow("debilitated Fighting cannot make close attacks");
    expect(session).toEqual(before);
  });

  it("accepts ranged attacks for Debilitated Fighting", () => {
    expect(() =>
      assertSessionAttackAllowed(
        sessionWithCondition("debilitated-fighting"),
        "hero-1",
        "ranged",
      ),
    ).not.toThrow();
  });
});
