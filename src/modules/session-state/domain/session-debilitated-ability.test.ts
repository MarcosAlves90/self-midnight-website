import { describe, expect, it } from "vitest";

import { applySessionEvent, createSessionState } from "./session-state";
import {
  DEBILITATED_CONDITION_IDS,
  getDebilitatedAbilityId,
  getSessionDebilitatedAbilityIds,
  isDebilitatedCondition,
} from "./session-debilitated-ability";

const catalog = [
  ["debilitated-strength", "FOR"],
  ["debilitated-stamina", "VIG"],
  ["debilitated-agility", "AGI"],
  ["debilitated-dexterity", "DES"],
  ["debilitated-fighting", "LUT"],
  ["debilitated-intellect", "INT"],
  ["debilitated-awareness", "PRO"],
  ["debilitated-presence", "PRE"],
] as const;

function sessionWithConditions(
  conditions: readonly { participantId: string; conditionId: string }[],
) {
  return conditions.reduce(
    (session, condition, index) =>
      applySessionEvent(session, {
        type: "apply-condition",
        condition: {
          id: `debilitated-${index + 1}`,
          participantId: condition.participantId,
          conditionId: condition.conditionId,
          label: condition.conditionId,
          components: ["condition"],
        },
      }).state,
    createSessionState(),
  );
}

describe("debilitated ability catalog", () => {
  it("maps each stable condition id to one character ability id", () => {
    expect(DEBILITATED_CONDITION_IDS).toEqual(
      catalog.map(([conditionId]) => conditionId),
    );

    for (const [conditionId, abilityId] of catalog) {
      expect(getDebilitatedAbilityId(conditionId)).toBe(abilityId);
      expect(isDebilitatedCondition(conditionId)).toBe(true);
    }
  });

  it.each(["debilitated", "disabled-strength", "debilitated-unknown", ""])(
    "does not classify %s as a known debilitated ability",
    (conditionId) => {
      expect(getDebilitatedAbilityId(conditionId)).toBeUndefined();
      expect(isDebilitatedCondition(conditionId)).toBe(false);
    },
  );

  it("projects abilities by participant in a stable catalog order without mutation", () => {
    const session = sessionWithConditions([
      { participantId: "hero-1", conditionId: "debilitated-fighting" },
      { participantId: "hero-1", conditionId: "debilitated-strength" },
      { participantId: "villain-1", conditionId: "debilitated-dexterity" },
    ]);
    const before = structuredClone(session);

    expect(getSessionDebilitatedAbilityIds(session, "hero-1")).toEqual([
      "FOR",
      "LUT",
    ]);
    expect(getSessionDebilitatedAbilityIds(session, "villain-1")).toEqual([
      "DES",
    ]);
    expect(getSessionDebilitatedAbilityIds(session, "missing")).toEqual([]);
    expect(session).toEqual(before);
  });
});
