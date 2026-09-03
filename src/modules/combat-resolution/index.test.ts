import { describe, expect, it } from "vitest";

import type { AttackRequest, SavingThrowRequest } from ".";
import { resolveAttack, resolveSavingThrow } from ".";

const attack: AttackRequest = {
  attackerId: "hero-1",
  targetId: "villain-1",
  effectId: "strike-1",
  modifiers: [{ label: "Ataque", value: 2 }],
  targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
};

const savingThrow: SavingThrowRequest = {
  attackerId: "villain-1",
  targetId: "hero-1",
  effectId: "stun-1",
  save: "fortitude",
  modifiers: [{ label: "Fortitude", value: 2 }],
  difficulty: { label: "CD", value: 15, kind: "cd" },
};

describe("combat-resolution public API", () => {
  it("exports attack and saving throw adapters without internal imports", () => {
    expect(resolveAttack(attack, () => 15).outcome).toBe("hit");
    expect(resolveSavingThrow(savingThrow, () => 15).outcome).toBe("resisted");
  });
});
