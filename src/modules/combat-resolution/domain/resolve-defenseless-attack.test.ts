import { describe, expect, it, vi } from "vitest";

import type { AttackRequest } from "./types";
import { resolveDefenselessAttack } from "./resolve-defenseless-attack";

const attack: AttackRequest = {
  attackerId: "hero-1",
  targetId: "villain-1",
  effectId: "strike-1",
  modifiers: [{ label: "Ataque", value: 2 }],
  targetDefense: {
    label: "Esquiva",
    value: 0,
    kind: "defesa",
    defenseless: true,
  },
};

describe("resolveDefenselessAttack", () => {
  it("resolves routine attacks with effective d20 10 without rolling", () => {
    const rollD20 = vi.fn(() => 1);

    const result = resolveDefenselessAttack(
      { attack, mode: "routine" },
      rollD20,
    );

    expect(rollD20).not.toHaveBeenCalled();
    expect(result.mode).toBe("routine");
    expect(result.attack.check.request.d20).toBe(10);
    expect(result.attack.outcome).toBe("hit");
    expect(result.criticalHit).toBe(false);
  });

  it("marks a hit from a normal attack as critical", () => {
    const result = resolveDefenselessAttack(
      { attack, mode: "normal" },
      () => 10,
    );

    expect(result.attack.outcome).toBe("hit");
    expect(result.criticalHit).toBe(true);
  });

  it("does not mark a missed normal attack as critical", () => {
    const result = resolveDefenselessAttack(
      { attack, mode: "normal" },
      () => 1,
    );

    expect(result.attack.outcome).toBe("miss");
    expect(result.criticalHit).toBe(false);
  });

  it("requires the explicit defenseless target marker", () => {
    expect(() =>
      resolveDefenselessAttack({
        attack: {
          ...attack,
          targetDefense: { ...attack.targetDefense, defenseless: false },
        },
        mode: "routine",
      }),
    ).toThrow("defenseless target");
  });

  it("rejects an invalid mode", () => {
    expect(() =>
      resolveDefenselessAttack({
        attack,
        mode: "invalid" as "routine",
      }),
    ).toThrow("mode is invalid");
  });
});
