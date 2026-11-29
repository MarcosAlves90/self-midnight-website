import { describe, expect, it } from "vitest";
import { resolveGrabEscape, resolveGrabResistance } from "./grab-checks";

describe("Grab/Escape checks (Deluxe Hero's Handbook pp. 247–248)", () => {
  it("uses the higher of Strength and Dodge and holds at one failure degree", () => {
    const result = resolveGrabResistance({
      grabRank: 5,
      strength: 2,
      dodge: 6,
      roll: 8,
    });
    expect(result).toMatchObject({
      degree: 1,
      resistance: "dodge",
      condition: "restrained",
    });
    expect(result.check.total).toBe(14);
  });
  it("binds at two failures or a cumulative second degree; a resisted improvement releases", () => {
    const request = { grabRank: 5, strength: 3, dodge: 1 };
    expect(resolveGrabResistance({ ...request, roll: 6 }).condition).toBe(
      "bound",
    );
    expect(
      resolveGrabResistance({ ...request, priorDegree: 1, roll: 11 }).degree,
    ).toBe(2);
    expect(
      resolveGrabResistance({ ...request, priorDegree: 1, roll: 12 }).condition,
    ).toBeNull();
  });
  it.each(["athletics", "acrobatics"] as const)(
    "lets %s escape on the fixed routine DC without a second d20",
    (skill) => {
      const request = { grabRank: 5, skill, skillBonus: 4 };
      expect(resolveGrabEscape({ ...request, roll: 10 }).escaped).toBe(false);
      expect(resolveGrabEscape({ ...request, roll: 11 }).escaped).toBe(true);
    },
  );
});
