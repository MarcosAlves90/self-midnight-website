import { describe, expect, it } from "vitest";

import { getConstructAbilitySemantics } from "./construct-ability-semantics";
import type { CharacterConstructProfile } from "./types";

const automaton: CharacterConstructProfile = {
  kind: "construct",
  absentAbilities: "intellect-presence",
  noStamina: true,
  fortitudeImmunity: true,
};

const immobileIntellect: CharacterConstructProfile = {
  kind: "construct",
  absentAbilities: "strength-agility",
  noStamina: true,
  fortitudeImmunity: true,
};

describe("getConstructAbilitySemantics", () => {
  it("projects the automaton restrictions into canonical ability ids", () => {
    expect(getConstructAbilitySemantics(automaton)).toEqual({
      mode: "automaton",
      absentAbilityIds: ["VIG", "INT", "PRE"],
      automaticFailureAbilityIds: ["VIG", "INT", "PRE"],
      interactionSkills: "immune",
      movement: "available",
      physicalActions: "available",
    });
  });

  it("projects an immobile intellect without inventing a condition", () => {
    expect(getConstructAbilitySemantics(immobileIntellect)).toEqual({
      mode: "immobile-intellect",
      absentAbilityIds: ["FOR", "VIG", "AGI"],
      automaticFailureAbilityIds: ["FOR", "VIG", "AGI"],
      interactionSkills: "available",
      movement: "immobile",
      physicalActions: "unavailable",
    });
  });

  it("does not expose shared mutable arrays and ignores invalid profiles", () => {
    const semantics = getConstructAbilitySemantics(automaton);
    if (!semantics) throw new Error("expected valid Construct semantics");

    (semantics.absentAbilityIds as string[]).push("VIG");

    expect(getConstructAbilitySemantics(automaton)?.absentAbilityIds).toEqual([
      "VIG",
      "INT",
      "PRE",
    ]);
    expect(
      getConstructAbilitySemantics({
        kind: "construct",
        absentAbilities: "presence-only",
        noStamina: false,
        fortitudeImmunity: false,
      }),
    ).toBeUndefined();
  });
});
