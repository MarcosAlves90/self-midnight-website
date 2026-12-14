import { describe, expect, it } from "vitest";

import type { CharacterBudgetInput } from "../../character-build/domain/types";
import type { Power } from "../../powers/domain/types";
import { listPowerAssetDependencies, planCanonicalAssetEdit } from "./plan-canonical-asset-edit";
import type { CharacterAsset } from "./types";

const input: CharacterBudgetInput = {
  powerLevel: 10,
  extraPoints: 0,
  attributes: [],
  defenses: { aparar: 0, esquiva: 0, resistencia: 0, vontade: 0, fortitude: 0 },
  skills: [],
  powers: [],
  assets: [],
  advantages: [{ id: "ep", advantageId: "equipamento", ranks: 5 }],
};
const power: Power = {
  id: "shield",
  name: "Synthetic Protection",
  effects: [{
    id: "protecao", name: "Proteção", description: "", category: "defesa",
    range: "pessoal", duration: "permanente", action: "nenhuma", baseCost: 1,
  }],
  rank: 5,
  modifiers: [],
  descriptors: [],
};
const device: CharacterAsset = {
  id: "device", name: "Synthetic Device", kind: "device", pointCost: 5,
  linkedPowerIds: [power.id],
};
const gear: CharacterAsset = {
  id: "gear", name: "Synthetic Protection gear", kind: "equipment", pointCost: 1,
  profile: { kind: "armor", category: "archaic", sessionPreset: "leather", protectionRank: 1 },
};
const manual: CharacterAsset = {
  id: "legacy", name: "Untouched synthetic gear", kind: "equipment", pointCost: 16,
  imageUrl: "https://example.com/synthetic.jpg",
};

describe("plan a same-sheet canonical inventory edit", () => {
  it("uses the power ledger once when buying a Device and preserves all unrelated data", () => {
    const sheet = { ...input, assets: [manual] };
    const before = JSON.stringify(sheet);
    const plan = planCanonicalAssetEdit(sheet, device, { unit: "PP", points: 5 }, { type: "add", power });
    expect(plan).toMatchObject({
      status: "ready",
      powers: [power],
      assets: [manual, device],
      budget: { initial: 150, totalSpent: 10, remaining: 140, spentByCategory: { powers: 5 } },
      equipment: { allowance: 25, spent: 16, remaining: 9 },
    });
    expect(JSON.stringify(sheet)).toBe(before);
  });

  it("quotes 25 EP, 17 spent, 8 remaining and refuses a forged quote even when a preset matches", () => {
    const sheet = { ...input, assets: [manual, device], powers: [power] };
    expect(planCanonicalAssetEdit(sheet, gear, { unit: "EP", points: 1 })).toMatchObject({
      status: "ready",
      equipment: { allowance: 25, spent: 17, remaining: 8 },
      budget: { spentByCategory: { powers: 5 } },
    });
    expect(planCanonicalAssetEdit(sheet, { ...gear, pointCost: 0 }, { unit: "EP", points: 0 }))
      .toMatchObject({ reason: "price-mismatch", price: { points: 1 } });
    expect(planCanonicalAssetEdit({ ...sheet, advantages: [] }, gear, { unit: "EP", points: 1 }))
      .toMatchObject({ reason: "ep-overflow" });
  });

  it("checks dependent vehicle alternates without revalidating unrelated legacy groups", () => {
    const vehicle = (id: string, points: number): CharacterAsset => ({
      id, name: id, kind: "equipment", pointCost: points,
      profile: { kind: "vehicle", size: "medium", strength: 0, toughness: 5, defense: 0,
        speed: [{ mode: "ground", effectId: "velocidade", rank: points }],
        construction: { version: 1, movementBilling: "alternate", features: [] } },
    });
    const base = vehicle("base", 7);
    const related: CharacterAsset = {
      ...vehicle("related", 4), pointCost: 1,
      alternateVehicle: { baseVehicleAssetId: base.id, fullPointCost: 4 },
    };
    const unrelated: CharacterAsset = {
      ...vehicle("unrelated", 3), pointCost: 1,
      alternateVehicle: { baseVehicleAssetId: "legacy-unavailable", fullPointCost: 3 },
    };
    const sheet = { ...input, assets: [base, related, unrelated] };
    expect(planCanonicalAssetEdit(sheet, vehicle(base.id, 3), { unit: "EP", points: 3 }))
      .toMatchObject({ status: "rejected", reason: "bad-asset" });
    expect(planCanonicalAssetEdit(sheet, vehicle(base.id, 4), { unit: "EP", points: 4 }))
      .toMatchObject({ status: "ready", assets: [vehicle(base.id, 4), related, unrelated] });
  });

  it("does not let an asset mutate an unrelated power or claim a sibling Device's root", () => {
    expect(planCanonicalAssetEdit(input, device, { unit: "PP", points: 5 },
      { type: "add", power: { ...power, id: "unrelated" } })).toMatchObject({ reason: "power-outside-asset" });
    expect(planCanonicalAssetEdit({ ...input, powers: [power], assets: [{ ...device, id: "other" }] },
      device, { unit: "PP", points: 5 })).toMatchObject({
      reason: "unpriced", price: { reason: "competing-device" },
    });
    expect(listPowerAssetDependencies("alt", [device], [
      { ...power, alternatives: [{ ...power, id: "alt" }] },
    ])).toEqual([device.id]);
  });

  it("rejects new PP overrun and worsening defense pairs without changing the old sheet", () => {
    expect(planCanonicalAssetEdit({ ...input, powerLevel: 0 }, device,
      { unit: "PP", points: 5 }, { type: "add", power })).toMatchObject({ reason: "pp-overflow" });
    const sheet = { ...input, defenses: { ...input.defenses, esquiva: 19 } };
    expect(planCanonicalAssetEdit(sheet, device, { unit: "PP", points: 5 }, { type: "add", power }))
      .toMatchObject({ reason: "power-level-or-configuration" });
    expect(sheet.powers).toEqual([]);
  });
});
