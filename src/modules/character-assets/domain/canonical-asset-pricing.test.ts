import { describe, expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";

import { getHandbookModifierDefinition } from "../../powers/domain/handbook-modifier-catalog";
import type { ModifierInstance, Power } from "../../powers/domain/types";
import { deriveCanonicalAssetPrice, diagnoseAssetPricing, previewExplicitlyOwnedDeviceQuote } from "./canonical-asset-pricing";
import { SESSION_EQUIPMENT_PRESETS } from "./session-equipment";
import type { CharacterAsset } from "./types";

const baseAsset: CharacterAsset = {
  id: "device",
  kind: "device",
  name: "Synthetic",
  pointCost: 5,
  linkedPowerIds: ["main"],
};
const removable = (indestructible = false): ModifierInstance => ({
  id: "removable",
  modifierId: "removivel",
  modifier: {
    id: "removivel",
    name: "Removível",
    description: "",
    type: "falha",
    costPerRank: -1,
  },
  options: { removableMode: "normal", indestructible },
});
const power = (rank: number, id = "main"): Power => ({
  id,
  name: "Synthetic effect",
  effects: [{
    id: "protecao", name: "Proteção", description: "", baseCost: 1,
    category: "defesa", range: "pessoal", duration: "permanente", action: "nenhuma",
  }],
  rank,
  descriptors: [],
  modifiers: [],
});

describe("canonical asset price candidates", () => {
  it.each([[98, false, 78], [5, false, 4], [5, true, 5]] as const)(
    "derives whole-power price: %i gross, Indestructible=%s, %i PP net",
    (rank, indestructible, points) => {
      const p = { ...power(rank), modifiers: [removable(indestructible)] };
      const asset = { ...baseAsset, deviceRemovability: "easily-removable" as const };
      expect(deriveCanonicalAssetPrice(asset, { assets: [asset], powers: [p] }))
        .toMatchObject({
          status: "derived", unit: "PP", source: "sheet-power", gross: rank, points,
          removability: "removable", indestructible,
        });
      expect(asset.pointCost).toBe(5);
      expect(asset.deviceRemovability).toBe("easily-removable");
    },
  );

  it.each([[10, 6], [12, 6]] as const)(
    "uses the canonical easily-removable quote for %i finalized gross PP",
    (gross, net) => {
      const powered = { ...power(gross), modifiers: [
        { ...removable(), options: { removableMode: "easy", indestructible: false } },
      ] };
      const price = deriveCanonicalAssetPrice(baseAsset, { assets: [baseAsset], powers: [powered] });
      expect(price).toMatchObject({
        status: "derived", source: "sheet-power", unit: "PP",
        gross, points: net, removability: "easily-removable",
      });
      // Quoting is not a checkout, an ownership inference, or a legacy repricing.
      expect(baseAsset.pointCost).toBe(5);
      expect(baseAsset.linkedPowerIds).toEqual(["main"]);
    },
  );

  it("prices the root of a flat array once and does not admit member links", () => {
    const p = { ...power(9), modifiers: [removable()],
      alternatives: [power(4, "alt")] };
    expect(deriveCanonicalAssetPrice(baseAsset, { assets: [baseAsset], powers: [p] }))
      .toMatchObject({ points: 8, gross: 10, memberIds: ["main", "alt"] });
    expect(deriveCanonicalAssetPrice({ ...baseAsset, linkedPowerIds: ["alt"] },
      { assets: [], powers: [p] })).toEqual({
      status: "unpriced", unit: "PP", reason: "non-root-power",
    });
    expect(deriveCanonicalAssetPrice(baseAsset, { assets: [baseAsset, {
      ...baseAsset, id: "other", linkedPowerIds: ["alt"],
    }], powers: [p] })).toMatchObject({ reason: "competing-device" });
  });

  it("refuses absent, ambiguous, duplicate, or conflicting references", () => {
    const p = power(10);
    expect(deriveCanonicalAssetPrice(baseAsset, { assets: [], powers: [] }))
      .toMatchObject({ reason: "missing-power" });
    expect(deriveCanonicalAssetPrice(baseAsset, { assets: [], powers: [p, p] }))
      .toMatchObject({ reason: "duplicate-reference" });
    expect(deriveCanonicalAssetPrice({ ...baseAsset, linkedPowerIds: ["main", "main"] },
      { assets: [], powers: [p] })).toMatchObject({ reason: "duplicate-reference" });
    expect(deriveCanonicalAssetPrice({ ...baseAsset, linkedPowerIds: ["main", "second"] },
      { assets: [], powers: [p, power(5, "second")] })).toMatchObject({ reason: "multiple-powers" });
  });

  it("refuses ambiguous discounts or nested arrays instead of rounding guessed groups", () => {
    const leaf = { ...power(1, "alt"), modifiers: [removable()] };
    expect(deriveCanonicalAssetPrice(baseAsset, { assets: [], powers: [
      { ...power(7), modifiers: [removable(), { ...removable(true), id: "second-flaw" }] },
    ] })).toMatchObject({ reason: "invalid-removable" });
    expect(deriveCanonicalAssetPrice(baseAsset, { assets: [], powers: [
      { ...power(7), alternatives: [leaf] },
    ] })).toMatchObject({ reason: "invalid-removable" });
    expect(deriveCanonicalAssetPrice(baseAsset, { assets: [], powers: [
      { ...power(7), alternatives: [{ ...leaf, alternatives: [power(1, "third")] }] },
    ] })).toMatchObject({ reason: "invalid-array" });
  });

  it("derives only exact equipment preset prices without trusting the declared cost", () => {
    const preset = SESSION_EQUIPMENT_PRESETS.leather;
    const equipment: CharacterAsset = {
      id: "gear", kind: "equipment", name: "Synthetic", pointCost: 999, profile: preset.profile,
    };
    const sheet = { assets: [equipment], powers: [] };
    expect(deriveCanonicalAssetPrice(equipment, sheet)).toEqual({
      status: "derived", unit: "EP", points: 1, source: "equipment-preset",
    });
    expect(deriveCanonicalAssetPrice({ ...equipment, profile: {
      kind: "armor", category: "archaic", sessionPreset: "leather", protectionRank: 4,
    } }, sheet)).toMatchObject({ reason: "unrecognized-equipment" });
    expect(equipment.pointCost).toBe(999);
  });
  it("dry-run distinguishes manual, narrative, unsupported, and discrepancies without mutating data", () => {
    const asset = { ...baseAsset, deviceRemovability: "easily-removable" as const };
    const sheet = { assets: [asset], powers: [
      { ...power(5), modifiers: [removable(true)] },
    ] };
    const snapshot = JSON.stringify(sheet);
    expect(diagnoseAssetPricing(asset, sheet)).toEqual({
      status: "discrepancy", unit: "PP", declared: 5, expected: 5, modifiersDiffer: true,
    });
    expect(diagnoseAssetPricing({ ...asset, deviceRemovability: "removable",
      deviceIndestructible: true }, sheet)).toMatchObject({ status: "consistent" });
    const equipment: CharacterAsset = { id: "manual", kind: "equipment", name: "Fixture", pointCost: 3 };
    expect(diagnoseAssetPricing(equipment, sheet)).toMatchObject({ status: "manual-legacy", declared: 3 });
    expect(diagnoseAssetPricing({ ...equipment, pointCost: 0 }, sheet))
      .toMatchObject({ status: "narrative", declared: 0 });
    expect(diagnoseAssetPricing(asset, { ...sheet, powers: [] }))
      .toMatchObject({ status: "unsupported", reason: "missing-power" });
    expect(JSON.stringify(sheet)).toBe(snapshot);
  });

  it("does not certify stored base overrides, unknown option prices or an over-budget alternate", () => {
    const root = power(5);
    const price = (entry: Power) => deriveCanonicalAssetPrice(baseAsset, { assets: [baseAsset], powers: [entry] });
    expect(price({ ...root, effectOptions: { protecao: { ppCost: 0 } } }))
      .toMatchObject({ reason: "invalid-power-price" });
    expect(price({ ...root, effects: [EFFECTS.find(({ id }) => id === "ambiente")!] }))
      .toMatchObject({ reason: "unsupported-power-price" });
    expect(price({ ...root, alternatives: [power(6, "alternate")] }))
      .toMatchObject({ reason: "alternate-over-budget" });
  });

  it("does not price repeatable flat ranks or use a switch fee to raise the array budget", () => {
    const flat = getHandbookModifierDefinition("afeta-tangivel")!;
    const marker = getHandbookModifierDefinition("efeito-alternativo")!;
    const price = (input: Power) => deriveCanonicalAssetPrice(baseAsset, { assets: [baseAsset], powers: [input] });
    expect(price({ ...power(5), modifiers: [{ id: "flat", modifierId: flat.id, modifier: flat,
      options: { rank: 5 } }] })).toMatchObject({ reason: "invalid-power-price" });
    expect(price({ ...power(5), modifiers: [{ id: "marker", modifierId: marker.id, modifier: marker }],
      alternatives: [power(6, "alt")] })).toMatchObject({ reason: "invalid-array" });
    expect(price({ ...power(5), alternatives: [power(5, "alt")] })).toMatchObject({ points: 6 });
  });

  it("reports malformed legacy links and ignores a stray link on an Equipment row", () => {
    const sheet = { powers: [power(5)], assets: [baseAsset, {
      ...baseAsset, kind: "equipment" as const, id: "legacy",
    }] };
    expect(deriveCanonicalAssetPrice(baseAsset, sheet)).toMatchObject({ points: 5 });
    expect(deriveCanonicalAssetPrice({ ...baseAsset, linkedPowerIds: "main" as unknown as string[] }, sheet))
      .toMatchObject({ reason: "invalid-reference-shape" });
  });

  it("does not certify free configuration changes on loaded powers", () => {
    const root = power(5);
    const price = (p: Power) => deriveCanonicalAssetPrice(baseAsset, { assets: [baseAsset], powers: [p] });
    for (const opts of [{ action: "livre" }, { range: "distancia" }, { duration: "sustentado" }] as const) {
      expect(price({ ...root, effectOptions: { protecao: opts } }))
        .toMatchObject({ reason: "unsupported-power-configuration" });
      expect(price({ ...root, effects: [{ ...root.effects[0], ...opts }] }))
        .toMatchObject({ reason: "unsupported-power-configuration" });
    }
    expect(price({ ...root, effectOptions: { protecao: { range: "pessoal", rank: 5 } } }))
      .toMatchObject({ status: "derived", points: 5 });
  });

  it("prices unconditional authorable Protection in EP without setting any session preset", () => {
    const profile = { kind: "armor", category: "archaic", protectionRank: 4 } as const;
    const asset: CharacterAsset = { id: "gear", name: "Synthetic", kind: "equipment", pointCost: 7, profile };
    const sheet = { assets: [asset], powers: [] };
    expect(deriveCanonicalAssetPrice(asset, sheet)).toEqual({
      status: "derived", unit: "EP", points: 4, source: "protection-component",
    });
    expect(asset.profile?.kind === "armor" && asset.profile.sessionPreset).toBeUndefined();
    expect(deriveCanonicalAssetPrice({ ...asset, profile: { ...profile, limitedTo: "Fictional condition" } }, sheet))
      .toMatchObject({ status: "unpriced" });
  });

});


describe("explicit Device graph quote, without a checkout or legacy conversion", () => {
  const p = { ...power(11), modifiers: [
    { ...removable(), options: { removableMode: "easy", indestructible: false } },
  ], alternatives: [power(4, "alt")] };
  const device = { ...baseAsset, linkedPowerIds: undefined };
  const scope = {
    sheetId: "sheet",
    sameSheetItemIds: new Set([baseAsset.id]),
    reservedLegacyDefinitionIds: new Set<string>(),
    explicitRoots: [{ root: p, owner: { kind: "item", sheetId: "sheet", itemId: baseAsset.id } as const }],
  };

  it("prices the same finalized array exactly as the existing canonical quote", () => {
    const previous = deriveCanonicalAssetPrice(baseAsset, { assets: [baseAsset], powers: [p] });
    const computed = previewExplicitlyOwnedDeviceQuote(baseAsset.id, { assets: [device], ownership: scope });
    expect(previous).toMatchObject({ points: 6, gross: 12, unit: "PP", memberIds: ["main", "alt"] });
    expect(computed).toEqual({
      kind: "priced", provenance: { kind: "item", sheetId: "sheet", itemId: "device", rootId: "main" },
      quote: previous,
    });
    expect(device.pointCost).toBe(5);
    expect(device.linkedPowerIds).toBeUndefined();
  });

  it("does not accept an explicit graph that would replace or compete with a legacy link", () => {
    expect(previewExplicitlyOwnedDeviceQuote(baseAsset.id, { assets: [baseAsset], ownership: scope }))
      .toEqual({ kind: "ineligible", reason: "legacy-device-link" });
    expect(previewExplicitlyOwnedDeviceQuote(baseAsset.id, {
      assets: [device, { ...baseAsset, id: "legacy", linkedPowerIds: ["alt"] }], ownership: scope,
    })).toEqual({ kind: "ineligible", reason: "competing-legacy-link" });
  });

  it("reports malformed link shapes without changing unrelated legacy records", () => {
    const malformed = { ...device, linkedPowerIds: "unexpected" } as unknown as CharacterAsset;
    expect(previewExplicitlyOwnedDeviceQuote(device.id, { assets: [malformed], ownership: scope }))
      .toEqual({ kind: "ineligible", reason: "invalid-device-link-shape" });
    const neighbor = { ...malformed, id: "existing-legacy" };
    expect(previewExplicitlyOwnedDeviceQuote(device.id, { assets: [device, neighbor], ownership: scope }))
      .toMatchObject({ kind: "priced", quote: { points: 6 } });
    expect(neighbor.linkedPowerIds).toBe("unexpected");
  });

  it("distinguishes a valid ownership topology from a graph with no verified price", () => {
    const unsupported = { ...p, effects: [], alternatives: [] };
    const ownership = { ...scope, explicitRoots: [{ ...scope.explicitRoots[0], root: unsupported }] };
    expect(previewExplicitlyOwnedDeviceQuote(device.id, { assets: [device], ownership })).toEqual({
      kind: "unpriced", provenance: { kind: "item", sheetId: "sheet", itemId: "device", rootId: "main" },
      quote: { status: "unpriced", unit: "PP", reason: "invalid-power-price" },
    });
  });

  it("does not infer a power from a personal definition or resolve a cross-sheet claim", () => {
    expect(previewExplicitlyOwnedDeviceQuote(baseAsset.id, {
      assets: [device], ownership: { ...scope, explicitRoots: [
        { root: p, owner: { kind: "personal", sheetId: "sheet" } },
      ] },
    })).toEqual({ kind: "ineligible", reason: "missing-or-ambiguous-root" });
    expect(previewExplicitlyOwnedDeviceQuote(baseAsset.id, {
      assets: [device], ownership: { ...scope, explicitRoots: [
        { root: p, owner: { kind: "item", sheetId: "other", itemId: baseAsset.id } },
      ] },
    })).toEqual({ kind: "ineligible", reason: "wrong-sheet" });
  });
});
