import { describe, expect, it } from "vitest";

import type { AbilityId } from "./ability-rank-snapshot";
import { applySessionEvent, createSessionState } from "./session-state";
import {
  getSessionCheckRestriction,
  type SessionCheckRestriction,
} from "./session-check-restriction";

function sessionWithAbsentAbilities(
  absentAbilities: readonly AbilityId[],
): ReturnType<typeof createSessionState> {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero-1",
    kind: "character",
    absentAbilities,
  }).state;
}

describe("session check restriction", () => {
  it.each<AbilityId>(["FOR", "VIG", "AGI", "DES", "LUT", "INT", "PRO", "PRE"])(
    "returns automatic-failure when %s is explicitly absent",
    (abilityId) => {
      const session = sessionWithAbsentAbilities([abilityId]);

      expect(
        getSessionCheckRestriction(session, "hero-1", abilityId),
      ).toBe<SessionCheckRestriction>("automatic-failure");
    },
  );

  it("returns none for a different ability or participant", () => {
    const session = sessionWithAbsentAbilities(["INT"]);

    expect(getSessionCheckRestriction(session, "hero-1", "PRO")).toBe("none");
    expect(getSessionCheckRestriction(session, "villain-1", "INT")).toBe(
      "none",
    );
    expect(getSessionCheckRestriction(session, "missing", "INT")).toBe("none");
  });

  it("does not infer automatic failure from Debilitated or a negative rank", () => {
    let session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
      baseAbilityRanks: {
        FOR: 0,
        VIG: 0,
        AGI: 0,
        DES: 0,
        LUT: 0,
        INT: -5,
        PRO: 0,
        PRE: 0,
      },
    }).state;
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "debilitated-intellect-1",
        participantId: "hero-1",
        conditionId: "debilitated-intellect",
        label: "Debilitated Intellect",
        components: ["condition"],
      },
    }).state;

    expect(getSessionCheckRestriction(session, "hero-1", "INT")).toBe("none");
  });

  it("does not mutate the session while answering", () => {
    const session = sessionWithAbsentAbilities(["INT"]);
    const before = structuredClone(session);

    getSessionCheckRestriction(session, "hero-1", "INT");

    expect(session).toEqual(before);
  });
});
