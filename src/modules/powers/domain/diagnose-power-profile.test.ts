import { describe, expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { getHandbookModifierDefinition } from "./handbook-modifier-catalog";
import { diagnosePowerProfile } from "./diagnose-power-profile";
import type { Power } from "./types";

function draft(effectId: string): Power {
  const effect = EFFECTS.find((entry) => entry.id === effectId)!;
  return { id: "power", name: effect.name, rank: 4, descriptors: [], modifiers: [], effects: [{ ...effect }] };
}

describe("power profile diagnostics", () => {
  it("uses the existing verified direct Damage pricing without declaring another profile certified", () => {
    expect(diagnosePowerProfile(draft("dano"))).toContainEqual(expect.objectContaining({ state: "verified", message: expect.stringContaining("4 PP") }));
    expect(diagnosePowerProfile(draft("aflicao"))).not.toContainEqual(expect.objectContaining({ state: "verified" }));
    expect(diagnosePowerProfile(draft("transformacao"))).toContainEqual(expect.objectContaining({ state: "gm", component: "Transformação" }));
  });

  it("accepts a catalogue default with multiple eligible effect types, not an explicit absent effect", () => {
    const power = draft("enfraquecer");
    const modifier = getHandbookModifierDefinition("amplo")!;
    power.modifiers = [{ id: "m", modifierId: modifier.id, modifier: structuredClone(modifier) }];
    expect(diagnosePowerProfile(power)).toContainEqual(expect.objectContaining({
      state: "partial", component: modifier.name, message: expect.stringContaining("Escopo reconhecido"),
    }));
    power.modifiers[0].appliesTo = ["nulificar"];
    expect(diagnosePowerProfile(power)).toContainEqual(expect.objectContaining({
      configurationProblem: true, component: modifier.name,
    }));
  });

  it("states the right power-level rule without treating an Area band as the full attack", () => {
    const power = draft("dano");
    expect(diagnosePowerProfile(power, 2)).toContainEqual(expect.objectContaining({
      component: "NP · Dano", message: expect.stringContaining("2× o NP"),
    }));
    power.effects[0].range = "percepcao";
    expect(diagnosePowerProfile(power, 2)).toContainEqual(expect.objectContaining({
      component: "NP · Dano", state: "not-evaluable", message: expect.stringContaining("ultrapassa NP 2"),
    }));
    const area = getHandbookModifierDefinition("area")!;
    power.modifiers = [{ id: "m", modifierId: area.id, modifier: area }];
    expect(diagnosePowerProfile(power, 2)).toContainEqual(expect.objectContaining({
      component: "NP · Dano", state: "partial", message: expect.stringContaining("graduação própria"),
    }));
  });

  it("separates format from contextual descriptor rulings without changing a custom descriptor", () => {
    const power = draft("nulificar");
    expect(diagnosePowerProfile(power)).toContainEqual(expect.objectContaining({
      state: "gm", component: "Descritores",
    }));
    power.descriptors = ["Energia cristalina"]; // not a predefined label
    expect(diagnosePowerProfile(power)).toContainEqual(expect.objectContaining({
      state: "partial", component: "Descritores", message: expect.stringContaining("Nulificar"),
    }));
    power.descriptors.push("  ");
    expect(diagnosePowerProfile(power)).toContainEqual(expect.objectContaining({
      configurationProblem: true, component: "Descritores",
    }));
    expect(power.descriptors).toEqual(["Energia cristalina", "  "]);
  });

  it("isolates alternative discrepancies without promoting a member to complete array verification", () => {
    const primary = draft("dano");
    const alternate = draft("dano");
    alternate.id = "alternative";
    alternate.effects[0].baseCost = 8;
    primary.alternatives = [alternate];
    expect(diagnosePowerProfile(primary)).toContainEqual(expect.objectContaining({
      component: "Alternativo 1 · Dano", configurationProblem: true,
    }));
    expect(diagnosePowerProfile(primary)).not.toContainEqual(expect.objectContaining({ state: "verified" }));
  });

  it("does not reinterpret the cost or scope in an imported legacy sheet", () => {
    const legacy = draft("dano");
    legacy.effects[0].baseCost = 9;
    legacy.modifiers = [{ id: "m", modifierId: "independente",
      modifier: getHandbookModifierDefinition("independente")!, appliesTo: ["ilusão"] }];
    const unchanged = structuredClone(legacy);
    const result = diagnosePowerProfile(legacy);
    expect(result).not.toContainEqual(expect.objectContaining({ state: "verified" }));
    expect(result).toContainEqual(expect.objectContaining({ state: "not-evaluable", component: "Independente" }));
    expect(legacy).toEqual(unchanged);
  });
});
