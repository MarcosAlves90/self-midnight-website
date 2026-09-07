import { describe, expect, it } from "vitest";

import type { CharacterAsset } from "../../character-assets";
import { validateCharacterBuild } from "./validation";
import type { CharacterBudgetInput } from "./types";

const baseInput: CharacterBudgetInput = {
  powerLevel: 10,
  extraPoints: 0,
  attributes: [],
  defenses: {
    aparar: 0,
    esquiva: 0,
    fortitude: 0,
    resistencia: 0,
    vontade: 0,
  },
  skills: [],
  advantages: [{ id: "equipment", advantageId: "equipamento", ranks: 1 }],
  powers: [],
};

describe("character build equipment assets", () => {
  it("exposes equipment allowance and flags an over-budget inventory", () => {
    const asset: CharacterAsset = {
      id: "equip-1",
      name: "Armadura",
      kind: "equipment",
      pointCost: 6,
    };

    const report = validateCharacterBuild({
      ...baseInput,
      assets: [asset],
    });

    expect(report.equipmentBudget).toEqual({
      equipmentAdvantageRanks: 1,
      allowance: 5,
      spent: 6,
      remaining: -1,
    });
    expect(report.violations).toEqual([
      expect.objectContaining({
        code: "asset.equipment-budget.exceeded",
        path: "assets.equipmentBudget.remaining",
        severity: "error",
        actual: -1,
        limit: 0,
      }),
    ]);
  });

  it("does not create asset violations for a legacy input without assets", () => {
    const report = validateCharacterBuild(baseInput);

    expect(report.equipmentBudget).toEqual({
      equipmentAdvantageRanks: 1,
      allowance: 5,
      spent: 0,
      remaining: 5,
    });
    expect(report.violations).toEqual([]);
  });
});
