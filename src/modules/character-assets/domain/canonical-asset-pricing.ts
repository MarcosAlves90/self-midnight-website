import { quoteHeadquartersConstruction } from "./headquarters-construction";
import { EFFECTS } from "@/lib/powers/effects";
import { getHandbookEffect } from "../../powers/domain/handbook-effect-catalog";
import { getHandbookModifierDefinition } from "../../powers/domain/handbook-modifier-catalog";
import { findAlternateArrayMembership } from "../../powers/domain/alternate-array-membership";
import {
  calculateArrayMemberBudget,
  calculatePowerTotalCostDomain,
  DYNAMIC_ALTERNATE_MODIFIER_ID,
  doesModifierApplyToEffectDomain,
  getModifierEffectPricingDomain,
  getPowerModifierCostPerRankDomain,
  getPowerModifierPricingDomain,
  getWholePowerRemovable,
  isRemovableModifier,
} from "../../powers/domain/power-cost";
import type { Power } from "../../powers/domain/types";
import { quoteVehicleConstruction } from "./vehicle-construction";
import { quoteEquipmentCapability } from "./operational-equipment-capability";
import type { CharacterAsset } from "./types";
import { indexOwnedPowerDefinitions } from "./effect-ownership-graph";

type DeviceRemovability = NonNullable<CharacterAsset["deviceRemovability"]>;
type UnpricedReason =
  | "headquarters-construction-unavailable"
  | "vehicle-construction-unavailable"
  | "unrecognized-equipment"
  | "missing-power"
  | "non-root-power"
  | "invalid-array"
  | "competing-device"
  | "multiple-powers"
  | "duplicate-reference"
  | "invalid-removable"
  | "invalid-power-price"
  | "invalid-reference-shape"
  | "unsupported-power-price"
  | "unsupported-power-configuration"
  | "alternate-over-budget";

type CanonicalAssetPrice =
  | { status: "unpriced"; unit: "EP" | "PP"; reason: UnpricedReason }
  | { status: "derived"; unit: "EP"; points: number; source: "equipment-preset" | "protection-component" | "equipment-capability" | "vehicle-construction" | "headquarters-construction"; fullVehiclePoints?: number }
  | {
      status: "derived";
      unit: "PP";
      points: number;
      gross: number;
      source: "sheet-power";
      rootId: string;
      memberIds: readonly string[];
      removability?: DeviceRemovability;
      indestructible: boolean;
    };

const unpriced = <Unit extends "EP" | "PP">(unit: Unit, reason: UnpricedReason) =>
  ({ status: "unpriced", unit, reason } as const);

type CanonicalDeviceGraphPrice = Extract<CanonicalAssetPrice, { status: "derived"; unit: "PP" }>
  | { status: "unpriced"; unit: "PP"; reason: UnpricedReason };

const positiveRank = (rank: number) => Number.isSafeInteger(rank) && rank > 0;

function validatePowerPriceInput(power: Power, allowDefaultTransformForTemporary = false): UnpricedReason | undefined {
  if (!positiveRank(power.rank) || !Array.isArray(power.effects) || !power.effects.length ||
      !Array.isArray(power.modifiers) || power.effects.some((effect) => !effect?.id))
    return "invalid-power-price";
  const ids = new Set(power.effects.map(({ id }) => id));
  if (ids.size !== power.effects.length ||
      Object.keys(power.effectOptions ?? {}).some((id) => !ids.has(id)))
    return "invalid-power-price";
  for (const effect of power.effects) {
    const source = getHandbookEffect(effect.id)?.price;
    const definition = EFFECTS.find(({ id }) => id === effect.id);
    const options = power.effectOptions?.[effect.id];
    if (!definition || definition.category !== effect.category ||
        (["action", "range", "duration"] as const).some((key) =>
          effect[key] !== definition[key] || (options?.[key] !== undefined && options[key] !== definition[key])))
      return "unsupported-power-configuration";
    // Option/trait prices may need additional source-specific decisions rather
    // than letting a submitted base amount become a canonical certified rate.
    const pointsPerRank = source?.kind === "fixed-rate" ? source.pointsPerRank :
      allowDefaultTransformForTemporary && effect.id === "transformacao" &&
      source?.kind === "option-rate" && source.allowedRates.includes(2) ? 2 : undefined;
    if (pointsPerRank === undefined) return "unsupported-power-price";
    if (effect.baseCost !== pointsPerRank ||
        (options?.ppCost !== undefined && options.ppCost !== pointsPerRank) ||
        (options?.rank !== undefined && !positiveRank(options.rank)))
      return "invalid-power-price";
  }
  const instanceIds = new Set<string>();
  for (const entry of power.modifiers) {
    if (!entry?.id || instanceIds.has(entry.id) || entry.modifierId !== entry.modifier?.id) return "invalid-power-price";
    instanceIds.add(entry.id);
    // A saved static switch-fee marker alongside actual alternatives is not
    // an extra member trait. Reject that shape rather than buying the fee twice
    // or using it to increase the primary member budget.
    if (entry.modifierId === "efeito-alternativo") return "invalid-array";
    // Their costs are driven by the existing dedicated array/Removable rules.
    if (isRemovableModifier(entry) || entry.modifierId === DYNAMIC_ALTERNATE_MODIFIER_ID) continue;
    const definition = getHandbookModifierDefinition(entry.modifierId);
    if (!definition) return "unsupported-power-price";
    if (entry.modifier.type !== definition.type) return "invalid-power-price";
    const rank = entry.options?.rank ?? 1;
    const scope = entry.appliesTo ?? entry.modifier.appliesTo;
    if (typeof rank !== "number" || !positiveRank(rank) ||
        (scope !== undefined && !Array.isArray(scope)))
      return "invalid-power-price";
    const applied = power.effects.filter((effect) => doesModifierApplyToEffectDomain(entry, effect.id));
    if (!applied.length || applied.some(({ id }) => definition.appliesTo && !definition.appliesTo.includes(id)))
      return "invalid-power-price";
    for (const effect of applied) {
      const expected = getModifierEffectPricingDomain(effect, definition);
      const actual = getPowerModifierPricingDomain(effect, entry);
      const options = power.effectOptions?.[effect.id] ?? {};
      const canonicalEntry = { ...entry, modifier: definition, options: { ...entry.options, costPerRank: undefined } };
      const flatByRank = expected.isFlat && ["acurado", "alcance", "penetrante"].includes(entry.modifierId);
      const expectedCost = flatByRank ? rank : getPowerModifierCostPerRankDomain(effect, options, canonicalEntry);
      if ((expected.isFlat && !flatByRank && rank !== 1) ||
          actual.isFlat !== expected.isFlat || actual.rankBasis !== expected.rankBasis ||
          getPowerModifierCostPerRankDomain(effect, options, entry) !== expectedCost)
        return "invalid-power-price";
    }
  }
}

/** For one temporary mode only. Preserve the Handbook's narrow 2 PP
 * Transform input/output case used by the existing creation workflow.
 * This does not certify the selectable higher rates or Permanent Devices. */
export function deriveCanonicalTemporaryPowerCost(power: Power): number | undefined {
  if (!power.effects.length || power.alternatives?.length || power.modifiers.some(isRemovableModifier) ||
      validatePowerPriceInput(power, true)) return;
  const price = calculatePowerTotalCostDomain(power);
  return Number.isSafeInteger(price) && price > 0 ? price : undefined;
}

/**
 * Price the resolved canonical graph once. Provenance, legacy links, scope,
 * and membership are resolved by the caller before entering this shared
 * arithmetic boundary. This function does not authorize or persist an item.
 */
function priceCanonicalDeviceGraph(power: Power, memberIds: readonly string[]): CanonicalDeviceGraphPrice {
  for (const member of [power, ...(power.alternatives ?? [])]) {
    const priceError = validatePowerPriceInput(member);
    if (priceError) return unpriced("PP", priceError);
  }
  if (power.alternatives?.length) {
    if (power.alternatives.some((child) => child.modifiers.some(isRemovableModifier)))
      return unpriced("PP", "invalid-removable");
    const budget = calculateArrayMemberBudget(power.effects, power.modifiers, power.effectOptions ?? {}, power.rank);
    if (power.alternatives.some((member) =>
      calculateArrayMemberBudget(member.effects, member.modifiers, member.effectOptions ?? {}, member.rank) > budget))
      return unpriced("PP", "alternate-over-budget");
  }
  const whole = getWholePowerRemovable(power.effects, power.modifiers, memberIds.length > 1);
  if (!whole && power.modifiers.some(isRemovableModifier))
    return unpriced("PP", "invalid-removable");
  const gross = calculatePowerTotalCostDomain({
    ...power,
    modifiers: power.modifiers.filter((entry) => !isRemovableModifier(entry)),
  });
  const points = calculatePowerTotalCostDomain(power);
  if (!power.effects.length || !Number.isSafeInteger(gross) ||
      !Number.isSafeInteger(points) || points < 1 || points > gross)
    return unpriced("PP", "invalid-power-price");

  const removability: DeviceRemovability | undefined = !whole ? undefined
    : whole.options?.removableMode === "easy" ? "easily-removable" : "removable";
  return {
    status: "derived", unit: "PP", points, gross, source: "sheet-power", rootId: power.id, memberIds,
    ...(removability ? { removability } : {}),
    indestructible: whole?.options?.indestructible === true,
  };
}

/**
 * Derive a candidate, without changing an asset, debiting a pool, certifying
 * an effect for execution or assigning authority to a supplied Power object.
 * Callers must supply the sheet's canonical, unprojected powers. Multiple
 * independent roots are deliberately unresolved: no discount is assumed.
 */
export function deriveCanonicalAssetPrice(
  asset: CharacterAsset,
  sheet: { assets: readonly CharacterAsset[]; powers: readonly Power[] },
): CanonicalAssetPrice {
  if (asset.kind === "equipment") {
    if (asset.profile?.kind === "vehicle" && Object.hasOwn(asset.profile, "construction")) {
      const quote = quoteVehicleConstruction(asset.profile);
      return quote.status !== "priced" ? unpriced("EP", "vehicle-construction-unavailable") : {
        status: "derived", unit: "EP", points: asset.alternateVehicle ? 1 : quote.points,
        source: "vehicle-construction", fullVehiclePoints: quote.points,
      };
    }
    if (asset.profile?.kind === "headquarters" && Object.hasOwn(asset.profile, "construction")) {
      const quote = quoteHeadquartersConstruction(asset.profile);
      return quote.status === "priced"
        ? { status: "derived", unit: "EP", points: quote.points, source: "headquarters-construction" }
        : unpriced("EP", "headquarters-construction-unavailable");
    }
    const evidence = quoteEquipmentCapability(asset);
    if (evidence.status !== "certified") return unpriced("EP", "unrecognized-equipment");
    const profile = asset.profile;
    const preset = (profile?.kind === "armor" || profile?.kind === "weapon") && profile.sessionPreset;
    const source = preset ? "equipment-preset"
      : evidence.kind === "protection" && evidence.imperviousRank === 0
        ? "protection-component" : "equipment-capability";
    return { status: "derived", unit: "EP", points: evidence.points, source };
  }

  if (!Array.isArray(sheet.assets) || !Array.isArray(sheet.powers) ||
      (asset.linkedPowerIds !== undefined && !Array.isArray(asset.linkedPowerIds)))
    return unpriced("PP", "invalid-reference-shape");
  const ids = asset.linkedPowerIds ?? [];
  // Preserve unrelated legacy records when they cannot name an owned root.
  const powers: readonly Power[] = sheet.powers.filter((power: Power) => typeof power?.id === "string");
  if (new Set(ids).size !== ids.length || sheet.assets.filter((row) => row?.id === asset.id).length > 1)
    return unpriced("PP", "duplicate-reference");
  if (!ids.length || ids.some((id) => typeof id !== "string" || !id.trim()))
    return unpriced("PP", "missing-power");
  if (ids.length !== 1) return unpriced("PP", "multiple-powers");

  const [rootId] = ids;
  const roots = powers.filter((power) => power.id === rootId);
  const matchingChildren = powers.flatMap((power) =>
    Array.isArray(power.alternatives)
      ? power.alternatives.filter((child) => child?.id === rootId)
      : [],
  );
  if (roots.length > 1 || (roots.length === 1 && matchingChildren.length))
    return unpriced("PP", "duplicate-reference");
  const power = roots[0];
  if (!power)
    return unpriced("PP", matchingChildren.length ? "non-root-power" : "missing-power");
  if (power.alternatives !== undefined && !Array.isArray(power.alternatives))
    return unpriced("PP", "invalid-array");
  const membership = findAlternateArrayMembership(powers, rootId);
  if (power.alternatives?.length && membership?.arrayId !== rootId)
    return unpriced("PP", "invalid-array");
  const memberIds = membership?.memberIds ?? [rootId];
  if (sheet.assets.some((other) => other?.kind === "device" && other.id !== asset.id &&
      Array.isArray(other.linkedPowerIds) && other.linkedPowerIds.some((id: unknown) => typeof id === "string" && memberIds.includes(id))))
    return unpriced("PP", "competing-device");
  return priceCanonicalDeviceGraph(power, memberIds);
}

/**
 * Read-only preview of a quote using an explicit, already validated in-memory
 * graph. No client route calls this, and it does not infer ownership from
 * linkedPowerIds, decide permissions, or create a purchase or ledger entry.
 */
export function previewExplicitlyOwnedDeviceQuote(
  deviceId: string,
  authority: {
    assets: readonly CharacterAsset[];
    ownership: Parameters<typeof indexOwnedPowerDefinitions>[0];
  },
) {
  const matching = authority.assets.filter((asset) => asset?.id === deviceId);
  const device = matching[0];
  if (matching.length !== 1 || device?.kind !== "device") {
    return { kind: "ineligible", reason: "missing-or-ambiguous-device" } as const;
  }
  if (device.linkedPowerIds !== undefined && !Array.isArray(device.linkedPowerIds)) {
    return { kind: "ineligible", reason: "invalid-device-link-shape" } as const;
  }
  if (device.linkedPowerIds?.length) {
    return { kind: "ineligible", reason: "legacy-device-link" } as const;
  }
  const ownership = indexOwnedPowerDefinitions(authority.ownership);
  if (!ownership.ok) return { kind: "ineligible", reason: ownership.issue } as const;

  const ownedRoots = authority.ownership.explicitRoots
    .filter(({ owner }) => owner.kind === "item" && owner.itemId === deviceId);
  if (ownedRoots.length !== 1) {
    return { kind: "ineligible", reason: "missing-or-ambiguous-root" } as const;
  }
  const root = ownedRoots[0].root;
  const memberIds = new Set([root.id, ...(root.alternatives ?? []).map(({ id }) => id)]);
  // An existing legacy attachment is not authorization to claim or reprice it.
  if (authority.assets.some((asset) => Array.isArray(asset?.linkedPowerIds) &&
      asset.linkedPowerIds.some((id) => memberIds.has(id)))) {
    return { kind: "ineligible", reason: "competing-legacy-link" } as const;
  }
  const provenance = { kind: "item", sheetId: authority.ownership.sheetId, itemId: device.id, rootId: root.id } as const;
  const quote = priceCanonicalDeviceGraph(root, [...memberIds]);
  return quote.status === "derived"
    ? { kind: "priced", provenance, quote } as const
    : { kind: "unpriced", provenance, quote } as const;
}

export type AssetPricingDiagnosis =
  | { status: "manual-legacy" | "narrative" | "unsupported"; unit: "EP" | "PP"; declared: number; reason: UnpricedReason }
  | {
      status: "consistent" | "discrepancy";
      unit: "EP" | "PP";
      declared: number;
      expected: number;
      modifiersDiffer: boolean;
    };

/**
 * Dry-run comparison for existing assets. No schema upgrade, mutation or
 * rebudgeting is performed, including when a legacy value disagrees.
 */
export function diagnoseAssetPricing(
  asset: CharacterAsset,
  sheet: Parameters<typeof deriveCanonicalAssetPrice>[1],
): AssetPricingDiagnosis {
  const result = deriveCanonicalAssetPrice(asset, sheet);
  if (result.status === "unpriced") {
    const status = asset.kind === "equipment" && !asset.profile && result.reason === "unrecognized-equipment"
      ? asset.pointCost === 0 ? "narrative" : "manual-legacy"
      : "unsupported";
    return { status, unit: result.unit, declared: asset.pointCost, reason: result.reason };
  }
  const modifiersDiffer = result.unit === "PP" &&
    (result.removability !== asset.deviceRemovability ||
      result.indestructible !== (asset.deviceIndestructible === true));
  return {
    status: result.points === asset.pointCost && !modifiersDiffer ? "consistent" : "discrepancy",
    unit: result.unit,
    declared: asset.pointCost,
    expected: result.points,
    modifiersDiffer,
  };
}


/** A dry run over an already authorized sheet; never accesses remote data. */
export function diagnoseInventoryPrices(
  sheet: Parameters<typeof deriveCanonicalAssetPrice>[1],
): Array<{ assetId: string; diagnosis: AssetPricingDiagnosis }> {
  return sheet.assets.map((asset) => ({ assetId: asset.id, diagnosis: diagnoseAssetPricing(asset, sheet) }));
}
