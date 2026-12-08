import { describe, expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { getHandbookModifierDefinition } from "./handbook-modifier-catalog";
import { diagnosePowerProfile } from "./diagnose-power-profile";
import { calculatePowerCostDomain } from "./power-cost";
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

  it.each([2, 3, 4, 5, 99])("checks the effective Transform rate %s without replacing it", (ppCost) => {
    const power = draft("transformacao");
    power.effectOptions = { transformacao: { ppCost } };
    const original = structuredClone(power);
    const entry = diagnosePowerProfile(power).find(({ component }) => component === "Transformação");
    expect(entry?.configurationProblem).toBe(ppCost === 99 ? true : undefined);
    if (ppCost !== 99) expect(entry?.state).toBe("gm");
    expect(power).toEqual(original);
  });

  it("leaves an aggregate Environment cost to component-level review", () => {
    const power = draft("ambiente");
    power.effectOptions = { ambiente: { ppCost: 4 } };
    expect(diagnosePowerProfile(power)).toContainEqual(expect.objectContaining({
      component: power.name, state: "gm", message: expect.stringContaining("por componente"),
    }));
    expect(diagnosePowerProfile(power).find(({ component }) => component === power.name)?.configurationProblem)
      .toBeUndefined();
  });

  it.each(["stored", "override", "basis", "per-rank", "canonical"] as const)(
    "diagnoses Accurate's effective price and basis: %s", (variant) => {
      const power = draft("dano");
      const accurate = structuredClone(getHandbookModifierDefinition("acurado")!);
      if (variant === "stored") accurate.costPerRank = 0;
      if (variant === "per-rank") accurate.isFlat = false;
      if (variant === "basis") accurate.pricingByEffect = { dano: { rankBasis: "effect" } };
      power.modifiers = [{ id: "m", modifierId: accurate.id, modifier: accurate,
        ...(variant === "override" ? { options: { costPerRank: 0 } } : {}),
      }];
      expect(diagnosePowerProfile(power).find(({ component }) => component === accurate.name)?.configurationProblem)
        .toBe(variant === "canonical" ? undefined : true);
    },
  );

  it.each(["legacy-undercharge", "separate", "aggregate-override"] as const)(
    "audits the actual charge of two Accurate ranks: %s", (variant) => {
      const power = draft("dano");
      const accurate = structuredClone(getHandbookModifierDefinition("acurado")!);
      const mod = { id: "accurate-1", modifierId: accurate.id, modifier: accurate };
      if (variant === "separate") power.modifiers = [mod, { ...mod, id: "accurate-2" }];
      else power.modifiers = [{ ...mod, options: { rank: 2,
        ...(variant === "aggregate-override" ? { costPerRank: 2 } : {}),
      } }];
      const charge = () => calculatePowerCostDomain(power.effects, power.modifiers, {}, power.rank);
      const before = structuredClone(power);
      const disclosed = diagnosePowerProfile(power);
      expect(charge()).toBe(variant === "legacy-undercharge" ? 5 : 6);
      expect(disclosed.some(({ component, configurationProblem }) =>
        component === accurate.name && configurationProblem)).toBe(variant === "legacy-undercharge");
      expect(power).toEqual(before);
    },
  );

  it.each(["default", "missing", "empty", "explicit"] as const)(
    "evaluates actual application in a mixed power when the saved scope is %s", (variant) => {
      const power = draft("enfraquecer");
      power.effects.push(draft("dano").effects[0]);
      const broad = structuredClone(getHandbookModifierDefinition("amplo")!);
      if (variant === "missing") delete broad.appliesTo;
      if (variant === "empty") broad.appliesTo = [];
      power.modifiers = [{ id: "m", modifierId: broad.id, modifier: broad,
        ...(variant === "explicit" ? { appliesTo: ["dano"] } : {}),
      }];
      expect(diagnosePowerProfile(power).find(({ component }) => component === broad.name)?.configurationProblem)
        .toBe(variant === "default" ? undefined : true);
    },
  );

  it("reports the same Power Level boundary for Perception and Area as the encounter", () => {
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
      component: "NP · Dano", state: "not-evaluable", message: expect.stringContaining("ultrapassa NP 2"),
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
