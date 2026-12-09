import { describe, expect, it, vi } from "vitest";
import type { AdvantageInstance } from "./types";
import { hasApprovedSecondChanceCombatFocus, isSecondChanceFocusSelection, resolveSecondChance } from "./second-chance";

const fire = { kind: "effect", effectId: "dano", descriptor: "Fire" } as const;
const trip = { kind: "maneuver", maneuver: "trip" } as const;
const purchased: AdvantageInstance = {
  id: "second-chance-1", advantageId: "segunda_chance", ranks: 2, secondChanceFocuses: [fire, trip],
};

describe("Second Chance combat focus", () => {
  it("requires a purchased exact match and separate GM ratification", () => {
    const check = { kind: "effect", effectId: "dano", sourceDescriptors: ["  FIRE  ", "heat"] } as const;
    expect(hasApprovedSecondChanceCombatFocus([purchased], [fire], check)).toBe(true);
    expect(hasApprovedSecondChanceCombatFocus([], [fire], check)).toBe(false);
    expect(hasApprovedSecondChanceCombatFocus([purchased], [], check)).toBe(false);
    expect(hasApprovedSecondChanceCombatFocus([purchased], [trip], check)).toBe(false);
    expect(hasApprovedSecondChanceCombatFocus([purchased], [fire], { ...check, effectId: "aflicao" })).toBe(false);
    expect(hasApprovedSecondChanceCombatFocus([purchased], [fire], {
      ...check, sourceDescriptors: ["wildfire", "fire/heat"],
    })).toBe(false);
  });

  it("counts distinct normalized slots and rejects extra fields or general combat", () => {
    expect(isSecondChanceFocusSelection([fire, trip], 2)).toBe(true);
    expect(isSecondChanceFocusSelection([fire, { ...fire, descriptor: "fire" }], 2)).toBe(false);
    expect(isSecondChanceFocusSelection([{ ...trip, gmApproved: true }], 1)).toBe(false);
    expect(isSecondChanceFocusSelection([{ kind: "maneuver", maneuver: "all" }], 1)).toBe(false);
    expect(isSecondChanceFocusSelection([{ ...fire, descriptor: "" }], 1)).toBe(false);
  });

  it("rerolls a failed ratified check once and retains the higher failure", () => {
    const enabled = hasApprovedSecondChanceCombatFocus([purchased], [trip], trip);
    const roll = vi.fn().mockReturnValueOnce({ total: 11, failed: true })
      .mockReturnValueOnce({ total: 7, failed: true });
    const result = resolveSecondChance(enabled, roll, (attempt: { total: number; failed: boolean }) => attempt);
    expect(roll).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ result: { total: 11, failed: true }, reroll: { first: 11, second: 7 } });
  });
});
