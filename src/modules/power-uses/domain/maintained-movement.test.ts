import { describe, expect, it } from "vitest";
import type { ModifierInstance, Power } from "../../powers";
import { applyMovementEffectOperation, createMaintainedMovementOptions, interruptMaintainedMovement,
  reconcileMovementEffect } from "./maintained-movement";

function modifier(id: string, type: "extra" | "falha"): ModifierInstance {
  return { id, modifierId: id, modifier: { id, type, name: id, description: "", costPerRank: type === "extra" ? 1 : -1 } };
}
function flight(modifiers: ModifierInstance[] = []): Power {
  return {
    id: "flight", rank: 4, name: "Voo", descriptors: [], modifiers,
    effects: [{ id: "voo", name: "Voo", action: "livre", range: "pessoal",
      duration: "sustentado", description: "", category: "movimento", baseCost: 2 }],
  };
}
const source = { sourceAvailable: true, canSustain: true };
const increase = modifier("duracao-aumentada", "extra");
const permanent = modifier("permanente", "falha");

describe("movement duration (Deluxe pp. 147, 161, 193, 200)", () => {
  it("lapses a sustained movement power only after a missed own maintenance", () => {
    const [effect] = createMaintainedMovementOptions([flight()]);
    const active = applyMovementEffectOperation(effect, "activate", 1, true, true);
    expect(reconcileMovementEffect(active, { ...source, completedOwnRound: 1 })).toBe(active);
    const maintained = applyMovementEffectOperation(active, "maintain", 2, true, true);
    expect(applyMovementEffectOperation(maintained, "maintain", 2, true, true)).toBe(maintained);
    expect(reconcileMovementEffect(maintained, { ...source, completedOwnRound: 3 }).status).toBe("lapsed");
    expect(reconcileMovementEffect(maintained, { ...source, canSustain: false }).status).toBe("interrupted");
  });

  it("keeps Continuous movement while incapacitated, but does not restart it when a lost source returns", () => {
    const [effect] = createMaintainedMovementOptions([flight([increase])]);
    const active = applyMovementEffectOperation(effect, "activate", 1, true, true);
    expect(reconcileMovementEffect(active, { ...source, canSustain: false, completedOwnRound: 4 })).toBe(active);
    expect(() => applyMovementEffectOperation(active, "maintain", 4, true, true)).toThrow(/sustentado/);
    const stopped = reconcileMovementEffect(active, { ...source, sourceAvailable: false });
    expect(stopped.status).toBe("interrupted");
    expect(reconcileMovementEffect(stopped, { ...source, startingOwnTurn: true })).toBe(stopped);
    expect(applyMovementEffectOperation(active, "end", 4, true, true).status).toBe("inactive");
  });

  it("never requests an action for Permanent movement and restores it on the first eligible own turn", () => {
    expect(createMaintainedMovementOptions([flight([permanent])])).toEqual([]);
    const [effect] = createMaintainedMovementOptions([flight([increase, permanent])]);
    expect(effect.status).toBe("active");
    expect(() => applyMovementEffectOperation(effect, "end", 1, true, true)).toThrow(/permanente/);
    const countered = interruptMaintainedMovement(effect);
    expect(reconcileMovementEffect(countered, source)).toBe(countered);
    expect(reconcileMovementEffect(countered, { ...source, startingOwnTurn: true }).status).toBe("active");
    expect(reconcileMovementEffect(countered, { ...source, sourceAvailable: false, startingOwnTurn: true })).toBe(countered);
  });
});
