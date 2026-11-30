import { describe, expect, it, vi } from "vitest";
import { disarmFixture } from "./unarmed-disarm.test-fixture";
import { executeHideInPlainSight, type HideInPlainSightCommand } from "./execute-hide-in-plain-sight";

const check = { type: "hide-in-plain-sight", participantId: "actor", observerId: "holder",
  distanceFeet: 30, movement: "ground", cover: "cover", expectedVersion: 3 } as const satisfies HideInPlainSightCommand;
const advantage = { id: "hide", advantageId: "ocultar_se_a_plena_vista", ranks: 1 };

describe("Ocultar-se à Plena Vista (Deluxe pp.126–127,136)", () => {
  it("uses actual Stealth versus Perception without distraction penalties and does not relocate the actor", () => {
    const f = disarmFixture();
    const result = executeHideInPlainSight(f.encounter, f.session, check,
      { ...f.actor, advantages: [advantage] }, f.holder, vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(9));
    expect(result.lastHideInPlainSight).toMatchObject({ outcome: "hidden", stealthTotal: 12, perceptionTotal: 9 });
    expect(result.participants).toBe(f.encounter.participants);
    expect(result.directAttackVisibility).toBe(f.encounter.directAttackVisibility);
  });

  it("rejects absent entitlement, cover out of actual reach, and inactive flight before dice", () => {
    const f = disarmFixture();
    const actor = { ...f.actor, advantages: [advantage] };
    const dice = vi.fn();
    expect(() => executeHideInPlainSight(f.encounter, f.session, check, f.actor, f.holder, dice)).toThrow(/vantagem/);
    expect(() => executeHideInPlainSight(f.encounter, f.session, { ...check, distanceFeet: 30.5 }, actor, f.holder, dice))
      .toThrow(/alcance/);
    expect(() => executeHideInPlainSight(f.encounter, f.session, { ...check, movement: "flight" }, actor, f.holder, dice))
      .toThrow(/alcance/);
    expect(dice).not.toHaveBeenCalled();
  });
});
