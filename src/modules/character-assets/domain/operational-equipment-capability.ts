import {
  getSessionEquipmentPreset,
  SESSION_EQUIPMENT_PRESETS,
} from "./session-equipment-presets";
import type { CharacterAsset } from "./types";

const CRITICAL_THRESHOLDS = [16, 17, 18, 19, 20] as const;
export type EquipmentCriticalThreshold = (typeof CRITICAL_THRESHOLDS)[number];

export type EquipmentCapability =
  | {
      status: "certified";
      kind: "damage";
      range: "perto" | "distancia";
      baseEffectRank: number;
      strengthBased: boolean;
      strengthLimitRank?: number;
      criticalThreshold: EquipmentCriticalThreshold;
      descriptors: readonly string[];
      tracksNarrativeDepletion: boolean;
      points: number;
    }
  | {
      status: "certified";
      kind: "protection";
      rank: number;
      imperviousRank: number;
      points: number;
    }
  | {
      status: "certified";
      kind: "active-defense";
      rank: number;
      points: number;
    }
  | {
      status: "certified";
      kind: "repair-assistance";
      missingToolsPenalty: -2;
      points: 1;
    }
  | {
      status: "assisted";
      reason:
        | "no-profile"
        | "unsupported-rules"
        | "noncanonical-cost"
        | "unverified-budget"
        | "invalid-alternate-group"
        | "device-link";
    };

const assisted = (
  reason: Extract<EquipmentCapability, { status: "assisted" }>["reason"],
): EquipmentCapability => ({ status: "assisted", reason });
const positiveRank = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const plainTags = (values: unknown): values is readonly string[] =>
  Array.isArray(values) &&
  values.every((value) => typeof value === "string" && !!value.trim());
const onlyKeys = (value: object, allowed: readonly string[]) =>
  Object.keys(value).every((key) => allowed.includes(key));
const matchesCost = (asset: CharacterAsset, points: number) =>
  Number.isSafeInteger(points) && asset.pointCost === points;

/**
 * Rules for fictional tabletop effects and their Equipment Points only,
 * grounded in the Chapter 7 game tables. This classifies an already acquired
 * immutable profile; authorization, readiness, damage, PL, and the active
 * participant are still checked in the existing encounter/projection paths.
 */
export function quoteEquipmentCapability(
  asset: CharacterAsset,
): EquipmentCapability {
  if (asset.kind !== "equipment") return assisted("device-link");
  const profile = asset.profile;
  if (!profile) return assisted("no-profile");
  if (profile.kind === "tool") {
    return profile.feature === "multi-tool" &&
      Object.keys(profile).every((key) => key === "kind" || key === "feature")
      ? {
          status: "certified",
          kind: "repair-assistance",
          missingToolsPenalty: -2,
          points: 1,
        }
      : assisted("unsupported-rules");
  }
  const presetId =
    profile.kind === "weapon" || profile.kind === "armor"
      ? profile.sessionPreset
      : undefined;
  const legacy =
    presetId && Object.hasOwn(SESSION_EQUIPMENT_PRESETS, presetId)
      ? SESSION_EQUIPMENT_PRESETS[presetId]
      : undefined;
  const preset =
    legacy &&
    getSessionEquipmentPreset({ ...asset, pointCost: legacy.pointCost });
  // Do not silently reinterpret a corrupted legacy preset as a new profile.
  if (
    (profile.kind === "weapon" || profile.kind === "armor") &&
    profile.sessionPreset !== undefined &&
    !preset
  )
    return assisted("noncanonical-cost");
  if (profile.kind === "weapon") {
    const effect = profile.effect;
    if (
      !onlyKeys(profile, [
        "kind",
        "category",
        "effect",
        "criticalRange",
        "sessionPreset",
      ]) ||
      !effect ||
      typeof effect !== "object" ||
      !onlyKeys(effect, [
        "effectId",
        "rank",
        "descriptors",
        "strengthBased",
        "strengthLimitRank",
      ]) ||
      effect.effectId !== "dano" ||
      !positiveRank(effect.rank) ||
      (profile.category !== "melee" && profile.category !== "ranged") ||
      (effect.strengthBased !== undefined &&
        typeof effect.strengthBased !== "boolean") ||
      (effect.strengthBased === true
        ? profile.category !== "melee" ||
          !positiveRank(effect.strengthLimitRank)
        : effect.strengthLimitRank !== undefined) ||
      !CRITICAL_THRESHOLDS.some(
        (threshold) => threshold === profile.criticalRange,
      ) ||
      (effect.descriptors !== undefined && !plainTags(effect.descriptors))
    )
      return assisted("unsupported-rules");
    const points =
      effect.rank * (profile.category === "ranged" ? 2 : 1) +
      (20 - profile.criticalRange);
    if (!Number.isSafeInteger(points)) return assisted("unsupported-rules");
    return {
      status: "certified",
      kind: "damage",
      range: profile.category === "ranged" ? "distancia" : "perto",
      baseEffectRank: effect.rank,
      strengthBased: effect.strengthBased === true,
      ...(effect.strengthLimitRank === undefined
        ? {}
        : { strengthLimitRank: effect.strengthLimitRank }),
      criticalThreshold: profile.criticalRange as EquipmentCriticalThreshold,
      descriptors:
        preset === "light-pistol" ? ["balístico"] : (effect.descriptors ?? []),
      tracksNarrativeDepletion: preset === "light-pistol",
      points,
    };
  }
  if (profile.kind === "armor") {
    if (
      !onlyKeys(profile, [
        "kind",
        "category",
        "protectionRank",
        "activeDefenseBonus",
        "impervious",
        "limitedTo",
        "sessionPreset",
      ]) ||
      (profile.limitedTo !== undefined &&
        !(preset && profile.limitedTo === "")) ||
      (profile.impervious !== undefined &&
        typeof profile.impervious !== "boolean")
    )
      return assisted("unsupported-rules");
    if (profile.category === "shield") {
      if (
        !positiveRank(profile.activeDefenseBonus) ||
        profile.protectionRank !== undefined ||
        profile.impervious
      )
        return assisted("unsupported-rules");
      const points = 2 * profile.activeDefenseBonus;
      return Number.isSafeInteger(points)
        ? {
            status: "certified",
            kind: "active-defense",
            points,
            rank: profile.activeDefenseBonus,
          }
        : assisted("unsupported-rules");
    }
    if (
      (profile.category !== "archaic" && profile.category !== "modern") ||
      !positiveRank(profile.protectionRank) ||
      (profile.activeDefenseBonus !== undefined &&
        !(preset && profile.activeDefenseBonus === 0))
    )
      return assisted("unsupported-rules");
    const imperviousRank = profile.impervious ? profile.protectionRank : 0;
    const points = profile.protectionRank + imperviousRank;
    return Number.isSafeInteger(points)
      ? {
          status: "certified",
          kind: "protection",
          points,
          rank: profile.protectionRank,
          imperviousRank,
        }
      : assisted("unsupported-rules");
  }
  return assisted("unsupported-rules");
}

/** Verify the acquired frozen profile without silently changing its charge. */
export function resolveEquipmentCapability(
  asset: CharacterAsset,
): EquipmentCapability {
  const candidate = quoteEquipmentCapability(asset);
  if (candidate.status === "certified" && !matchesCost(asset, candidate.points))
    return assisted("noncanonical-cost");
  return candidate;
}
