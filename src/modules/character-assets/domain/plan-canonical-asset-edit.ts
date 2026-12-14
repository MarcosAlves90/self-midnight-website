import { getNewDependentAlternateVehicleViolation } from "./alternate-vehicles";
import { calculatePowerPointBreakdown } from "../../character-build/domain/economy";
import type { CharacterBudgetInput } from "../../character-build/domain/types";
import { validateCharacterBuild } from "../../character-build/domain/validation";
import { findAlternateArrayMembership } from "../../powers/domain/alternate-array-membership";
import type { Power } from "../../powers/domain/types";
import { calculateEquipmentPointBreakdown, getCharacterAssetValidationViolations } from "./asset-budget";
import { deriveCanonicalAssetPrice } from "./canonical-asset-pricing";
import type { CharacterAsset } from "./types";

type PowerUpsert = { type: "add" | "replace"; power: Power };
type Quote = ReturnType<typeof deriveCanonicalAssetPrice>;
type Blocker =
  | "duplicate-asset"
  | "campaign-financed-asset"
  | "power-outside-asset"
  | "power-conflict"
  | "unpriced"
  | "price-mismatch"
  | "bad-asset"
  | "ep-overflow"
  | "pp-overflow"
  | "power-level-or-configuration"
  | "incomplete-budget";

export function listPowerAssetDependencies(
  powerId: string,
  assets: readonly CharacterAsset[],
  powers: readonly Power[],
): string[] {
  const ids = findAlternateArrayMembership(powers, powerId)?.memberIds ?? [powerId];
  return assets.filter((asset) => asset.linkedPowerIds?.some((id) => ids.includes(id)))
    .map((asset) => asset.id);
}

/**
 * Pure, same-sheet preflight. The server still has to authenticate, compare the
 * revision, validate the request's shape, deduplicate the mutation and apply
 * these two replacement arrays as one transaction. No session is rewritten.
 */
export function planCanonicalAssetEdit(
  sheet: CharacterBudgetInput,
  proposed: CharacterAsset,
  submitted: { unit: "PP" | "EP"; points: number },
  powerChange?: PowerUpsert,
) {
  const rejected = (reason: Blocker, price?: Quote) =>
    ({ status: "rejected", reason, ...(price ? { price } : {}) } as const);

  const before = sheet.assets ?? [];
  const existing = before.filter(({ id }) => id === proposed.id);
  if (existing.length > 1) return rejected("duplicate-asset");
  if (proposed.id.startsWith("campaign-contribution:") || existing.some((asset) =>
      asset.campaignVehicleContribution || asset.campaignVehicleCostShare))
    return rejected("campaign-financed-asset");

  let powers = sheet.powers;
  if (powerChange) {
    const id = powerChange.power.id;
    if (proposed.kind !== "device" || proposed.linkedPowerIds?.length !== 1 ||
        proposed.linkedPowerIds[0] !== id ||
        (powerChange.type === "replace" && !existing[0]?.linkedPowerIds?.includes(id)))
      return rejected("power-outside-asset");
    const count = powers.filter((power) => power.id === id).length;
    if (count !== (powerChange.type === "add" ? 0 : 1))
      return rejected("power-conflict");
    powers = powerChange.type === "add"
      ? [...powers, powerChange.power]
      : powers.map((power) => power.id === id ? powerChange.power : power);
  }

  const assetIndex = before.findIndex((asset) => asset.id === proposed.id);
  const toAssetList = (asset: CharacterAsset) => assetIndex < 0
    ? [...before, asset]
    : before.map((row, i) => i === assetIndex ? asset : row);
  const price = deriveCanonicalAssetPrice(proposed, { assets: toAssetList(proposed), powers });
  if (price.status !== "derived") return rejected("unpriced", price);
  if (submitted.unit !== price.unit || submitted.points !== price.points || proposed.pointCost !== price.points)
    return rejected("price-mismatch", price);
  const {
    deviceRemovability: _oldMode,
    deviceIndestructible: _oldIndestructible,
    ...basic
  } = proposed;
  const asset: CharacterAsset = price.unit === "EP" ? basic : {
    ...basic,
    ...(price.removability ? { deviceRemovability: price.removability } : {}),
    ...(price.indestructible ? { deviceIndestructible: true } : {}),
  };
  const assets = toAssetList(asset);
  const path = `assets[${assetIndex < 0 ? before.length : assetIndex}]`;
  if (getNewDependentAlternateVehicleViolation(before, assets, asset.id) ||
    getCharacterAssetValidationViolations(assets, new Set(powers.map(({ id }) => id)))
    .some((item) => item.path === path || item.path.startsWith(path + ".")))
    return rejected("bad-asset", price);

  const equipment = calculateEquipmentPointBreakdown(sheet.advantages, assets);
  if (equipment.remaining < 0 && price.unit === "EP") return rejected("ep-overflow", price);
  let budget;
  try {
    budget = calculatePowerPointBreakdown({ ...sheet, assets, powers });
    if (!Number.isFinite(budget.remaining)) return rejected("incomplete-budget", price);
    if (budget.remaining < 0 && price.unit === "PP" &&
        budget.remaining < calculatePowerPointBreakdown(sheet).remaining)
      return rejected("pp-overflow", price);

    if (price.unit === "PP") {
      const pricedPowerIndex = powers.findIndex(({ id }) => id === price.rootId);
      const prefix = `powers[${pricedPowerIndex}]`;
      const { violations } = validateCharacterBuild({ ...sheet, assets, powers });
      if (violations.some((v) =>
        (v.path === prefix || v.path.startsWith(prefix + ".")) &&
        (v.severity === "error" || v.code === "power.attack-profile-missing")))
        return rejected("power-level-or-configuration", price);
      if (powerChange) {
        const previous = validateCharacterBuild(sheet).violations;
        if (violations.some((v) => v.code === "defense.projection-not-evaluable" ||
          (v.code === "defense.pair-limit" &&
            !previous.some((old) => old.code === v.code && old.path === v.path &&
              typeof old.actual === "number" && typeof v.actual === "number" && old.actual >= v.actual))))
          return rejected("power-level-or-configuration", price);
      }
    }
  } catch {
    // Stored legacy budget/shape problems are not an invitation to zero costs.
    return rejected("incomplete-budget", price);
  }
  return { status: "ready", assets, powers, asset, price, equipment, budget } as const;
}
