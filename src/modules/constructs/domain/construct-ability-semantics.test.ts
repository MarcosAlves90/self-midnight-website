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
      basePair: "intellect-presence",
      intelligence: "unintelligent",
      selfAwareness: "non-sentient",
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
      basePair: "strength-agility",
      intelligence: "intelligent",
      selfAwareness: "sentient",
      absentAbilityIds: ["FOR", "VIG", "AGI"],
      automaticFailureAbilityIds: ["FOR", "VIG", "AGI"],
      interactionSkills: "available",
      movement: "immobile",
      physicalActions: "unavailable",
    });
  });

  it("distinguishes intellect without self-awareness from physical mobility", () => {
    expect(getConstructAbilitySemantics({ ...automaton, restoredAbilities: ["INT"] })).toMatchObject({
      intelligence: "intelligent", selfAwareness: "non-sentient", movement: "available",
      absentAbilityIds: ["VIG", "PRE"],
    });
    expect(getConstructAbilitySemantics({ ...immobileIntellect, restoredAbilities: ["FOR"] })).toMatchObject({
      movement: "immobile", physicalActions: "unavailable", absentAbilityIds: ["VIG", "AGI"],
    });
    expect(getConstructAbilitySemantics({ ...immobileIntellect, restoredAbilities: ["FOR", "AGI"] })).toMatchObject({
      movement: "available", physicalActions: "available", absentAbilityIds: ["VIG"],
    });
    for (const restoredAbilities of [["VIG"], ["FOR"], ["INT", "INT"]]) {
      expect(getConstructAbilitySemantics({ ...automaton, restoredAbilities })).toBeUndefined();
    }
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
