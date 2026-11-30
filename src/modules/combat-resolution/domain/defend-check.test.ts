import { describe, expect, it, vi } from "vitest";
import { resolveAttack } from "./resolve-combat";

describe("Defend opposed active defense", () => {
  it.each([false, true])("makes a separate defense roll; improved=%s", (improved) => {
    const roll = vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(18);
    const outcome = resolveAttack({
      attackerId: "a", targetId: "b", effectId: "dano",
      modifiers: [{ label: "Ataque", value: 2 }],
      targetDefense: {
        label: "Esquiva", kind: "defesa", value: 17,
        defendCheck: { rank: 7, improved },
      },
    }, roll);
    expect(outcome.opposedDefense).toEqual({ d20: 1, adjustedD20: 11, total: improved ? 20 : 18 });
    expect(outcome.check.request.target.value).toBe(improved ? 20 : 18);
    expect(outcome.outcome).toBe("hit");
    expect(roll).toHaveBeenCalledTimes(2);
  });

  it("does not apply the opposed check without a Defend posture", () => {
    const roll = vi.fn(() => 16);
    const result = resolveAttack({
      attackerId: "a", targetId: "b", effectId: "dano", modifiers: [],
      targetDefense: { label: "Esquiva", kind: "defesa", value: 17 },
    }, roll);
    expect(result.opposedDefense).toBeUndefined();
    expect(result.outcome).toBe("miss");
    expect(roll).toHaveBeenCalledTimes(1);
  });
});
