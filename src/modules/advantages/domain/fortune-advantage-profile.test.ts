import { describe, expect, it } from "vitest";
import {
  getBeginnersLuckTemporaryRanks,
  isLeadershipConditionId,
  parseUltimateEffortFocus,
  ultimateEffortFocusKey,
} from "./fortune-advantage-profile";

describe("Fortune advantage rule profiles", () => {
  it.each([0, 1, 4])("allows +5 temporary ranks for a base of %i", (base) => {
    expect(getBeginnersLuckTemporaryRanks(base)).toBe(5);
  });

  it.each([5, 10, -1, 4.5, Number.NaN])("does not grant a bonus for %i ranks", (base) => {
    expect(getBeginnersLuckTemporaryRanks(base)).toBe(0);
  });

  it("recognizes only the listed standalone Leadership conditions", () => {
    expect(["tonto", "fatigado", "atordoado"].every(isLeadershipConditionId)).toBe(true);
    expect(["abalado", "exausto", "moribundo", "incapacitado", "vulneravel"].some(isLeadershipConditionId)).toBe(false);
  });

  it("separates typed Ultimate Effort variants and paid choice keys", () => {
    const aim = parseUltimateEffortFocus({ kind: "aim" });
    const resistance = parseUltimateEffortFocus({ kind: "resistance", defense: "fortitude" });
    const skill = parseUltimateEffortFocus({ kind: "skill", skillId: "tecnologia" });
    expect([aim, resistance, skill].map((focus) => focus && ultimateEffortFocusKey(focus))).toEqual([
      "aim", "resistance:fortitude", "skill:tecnologia",
    ]);
    expect(ultimateEffortFocusKey({ kind: "resistance", defense: "vontade" })).not.toBe(ultimateEffortFocusKey(resistance!));
  });

  it("rejects guessed types, values and inherited focus properties", () => {
    for (const candidate of [
      "aim", { kind: "aim", learned: true }, { kind: "resistance", defense: "damage" },
      { kind: "skill", skillId: " tecnologia " }, { kind: "skill", skillId: "" },
      Object.create({ kind: "aim" }),
    ]) expect(parseUltimateEffortFocus(candidate)).toBeUndefined();
  });
});
