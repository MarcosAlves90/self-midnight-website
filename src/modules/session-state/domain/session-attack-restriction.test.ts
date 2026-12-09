import { describe, expect, it } from "vitest";

import { applySessionEvent, createSessionState } from "./session-state";
import type { AbilityId } from "./ability-rank-snapshot";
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

  it("blocks physical attacks for absent Dexterity but leaves other attacks alone", () => {
    const session = sessionWithAbsentAbilities(["DES"]);

    expect(getSessionAttackRestriction(session, "hero-1", "close")).toBe(
      "physical-forbidden",
    );
    expect(getSessionAttackRestriction(session, "hero-1", "ranged")).toBe(
      "physical-forbidden",
    );
    expect(getSessionAttackRestriction(session, "hero-1", "other")).toBe(
      "none",
    );
  });

  it("blocks only close attacks for absent Fighting", () => {
    const session = sessionWithAbsentAbilities(["LUT"]);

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

  it("uses the broader physical restriction when Dexterity and Fighting are absent", () => {
    const session = sessionWithAbsentAbilities(["DES", "LUT"]);

    expect(getSessionAttackRestriction(session, "hero-1", "close")).toBe(
      "physical-forbidden",
    );
  });

  it("rejects absent Dexterity physical attacks without mutating the session", () => {
    const session = sessionWithAbsentAbilities(["DES"]);
    const before = structuredClone(session);

    expect(() =>
      assertSessionAttackAllowed(session, "hero-1", "ranged"),
    ).toThrow("absent Dexterity cannot make physical attacks");
    expect(session).toEqual(before);
  });

  it("blocks a physical attack when Strength and Agility are both absent", () => {
    const session = sessionWithAbsentAbilities(["FOR", "AGI"]);

    expect(
      getSessionAttackRestriction(session, "hero-1", "close", "physical"),
    ).toBe("physical-forbidden");
    expect(() =>
      assertSessionAttackAllowed(session, "hero-1", "close", "physical"),
    ).toThrow("absent Strength and Agility cannot make physical attacks");
  });

  it.each(["close", "ranged"] as const)("blocks %s physical attacks but not explicit mental attacks with only one buyback", (range) => {
    const base = sessionWithAbsentAbilities(["FOR", "VIG"]);
    const state = { ...base, participants: { ...base.participants, "hero-1": {
      ...base.participants["hero-1"], constructBasePair: "strength-agility" as const, noStamina: true,
    } } };
    expect(getSessionAttackRestriction(state, "hero-1", range, "physical")).toBe("physical-forbidden");
    expect(() => assertSessionAttackAllowed(state, "hero-1", range, "physical")).toThrow(/immobile construct/);
    expect(() => assertSessionAttackAllowed(state, "hero-1", range, "mental")).not.toThrow();
  });

  it("keeps a mental attack allowed for a Construct without Strength and Agility", () => {
    const session = sessionWithAbsentAbilities(["FOR", "AGI"]);

    expect(
      getSessionAttackRestriction(session, "hero-1", "close", "mental"),
    ).toBe("none");
    expect(() =>
      assertSessionAttackAllowed(session, "hero-1", "close", "mental"),
    ).not.toThrow();
  });
});
