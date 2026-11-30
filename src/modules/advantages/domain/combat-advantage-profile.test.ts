import { describe, expect, it } from "vitest";
import {
  getGeneralAttackAdvantage,
  getImprovedCriticalThreatMinimum,
  getPreciseAttackFocuses,
} from "./combat-advantage-profile";

describe("sheet combat advantage selection", () => {
  it("projects only the matching broad bonus without adding duplicate entries", () => {
    const advantages = [
      { id: "one", advantageId: "ataque_corpo_a_corpo", ranks: 3 },
      { id: "two", advantageId: "ataque_corpo_a_corpo", ranks: 1 },
      { id: "three", advantageId: "ataque_a_distancia", ranks: 2 },
    ];
    expect(getGeneralAttackAdvantage(advantages, "close")?.value).toBe(3);
    expect(getGeneralAttackAdvantage(advantages, "ranged")?.value).toBe(2);
  });

  it("expands only a specifically selected attack, at most to 16–20", () => {
    const blast = { powerId: "blast", effectId: "dano" };
    const other = { ...blast, effectId: "aflicao" };
    const advantages = [
      { id: "a", advantageId: "critico_aprimorado", ranks: 4, improvedCriticalAttack: blast },
      { id: "b", advantageId: "critico_aprimorado", ranks: 1, improvedCriticalAttack: blast },
      { id: "c", advantageId: "critico_aprimorado", ranks: 2, improvedCriticalAttack: other },
      { id: "d", advantageId: "critico_aprimorado", ranks: 4, notes: "outro ataque" },
    ];
    expect(getImprovedCriticalThreatMinimum(advantages, blast)).toBe(16);
    expect(getImprovedCriticalThreatMinimum(advantages, other)).toBe(18);
    expect(getImprovedCriticalThreatMinimum(advantages, { ...other, powerId: "narrative" })).toBe(20);
  });

  it("recognizes only purchased, distinct combinations, not descriptive notes", () => {
    expect(getPreciseAttackFocuses([
      { id: "a", advantageId: "ataque_preciso", ranks: 2, preciseAttackFocuses: ["ranged-cover", "ranged-cover", "close-concealment", "ranged-concealment"] },
      { id: "b", advantageId: "ataque_preciso", ranks: 1, notes: "ignora toda ocultação" },
    ])).toEqual(new Set(["ranged-cover", "close-concealment"]));
  });
});
