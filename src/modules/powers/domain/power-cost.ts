import {
  ENHANCED_TRAIT_ID,
  enhancedTraitScopeKey,
  REDUCED_TRAIT_ID,
  findBuildTrait,
  getReducedTraitDiscount,
  priceEnhancedRank,
  readEnhancedBuildRows,
} from "./enhanced-trait-build";
import type {
  Effect,
  EffectOptions,
  Modifier,
  ModifierInstance,
  ModifierRankBasis,
  Power,
} from "./types";

export const REMOVABLE_MODIFIER_ID = "removivel";

export const isRemovableModifier = (instance: ModifierInstance): boolean =>
  instance.modifierId === REMOVABLE_MODIFIER_ID;

const hasSupportedRemovableScope = (
  effects: Effect[],
  instance: ModifierInstance,
  isArray = false,
): boolean => {
  const targets = instance.appliesTo ?? instance.modifier.appliesTo;
  if (targets === undefined || targets.length === 0) return true;
  // Compatible with legacy entries selected from the only effect's card.
  return (
    !isArray &&
    effects.length === 1 &&
    targets.length === 1 &&
    targets[0] === effects[0].id
  );
};

export function getWholePowerRemovable(
  effects: Effect[],
  modifiers: ModifierInstance[],
  isArray = false,
): ModifierInstance | undefined {
  const entries = modifiers.filter(isRemovableModifier);
  if (entries.length !== 1) return;
  const [entry] = entries;
  const { removableMode, indestructible } = entry.options ?? {};
  if (
    hasSupportedRemovableScope(effects, entry, isArray) &&
    (removableMode === undefined ||
      removableMode === "normal" ||
      removableMode === "easy") &&
    (indestructible === undefined || typeof indestructible === "boolean")
  )
    return entry;
}

const applyRemovableDiscount = (
  gross: number,
  entry?: ModifierInstance,
): number => {
  if (!entry || !Number.isSafeInteger(gross) || gross < 1) return gross;
  const mode = entry.options?.removableMode;
  const indestructible = entry.options?.indestructible;
  const perBlock = mode === "easy" ? 2 : 1;
  const discount = Math.ceil(gross / 5) * perBlock - (indestructible ? 1 : 0);
  return Math.max(1, gross - discount);
};

export interface ResolvedModifierEffectPricing {
  costPerRank: number;
  isFlat: boolean;
  rankBasis: ModifierRankBasis;
}

export const getModifierEffectPricingDomain = (
  effect: Effect,
  modifier: Modifier,
): ResolvedModifierEffectPricing => {
  const effectPricing = modifier.pricingByEffect?.[effect.id];
  return {
    costPerRank: effectPricing?.costPerRank ?? modifier.costPerRank,
    isFlat: effectPricing?.isFlat ?? modifier.isFlat ?? false,
    rankBasis: effectPricing?.rankBasis ?? "modifier",
  };
};

export const getPowerModifierPricingDomain = (
  effect: Effect,
  instance: ModifierInstance,
): ResolvedModifierEffectPricing => {
  const pricing = getModifierEffectPricingDomain(effect, instance.modifier);
  const configuredCost = instance.options?.costPerRank as number | undefined;
  return {
    ...pricing,
    ...(configuredCost === undefined ? {} : { costPerRank: configuredCost }),
  };
};

export const doesModifierApplyToEffectDomain = (
  instance: ModifierInstance,
  effectId: string,
): boolean => {
  const targets = instance.appliesTo ?? instance.modifier.appliesTo;
  return (
    targets === undefined || targets.length === 0 || targets.includes(effectId)
  );
};

export const getPowerModifierIsFlatDomain = (
  effect: Effect,
  instance: ModifierInstance,
): boolean => getPowerModifierPricingDomain(effect, instance).isFlat;

export const getPowerModifierRankBasisDomain = (
  effect: Effect,
  instance: ModifierInstance,
): ModifierRankBasis =>
  getPowerModifierPricingDomain(effect, instance).rankBasis;

export const getPowerModifierRankDomain = (
  effect: Effect,
  effectOptions: EffectOptions,
  instance: ModifierInstance,
  fallbackRank: number = 1,
): number => {
  const pricing = getPowerModifierPricingDomain(effect, instance);
  if (pricing.rankBasis === "effect") {
    return Math.max(1, Number(effectOptions.rank ?? fallbackRank) || 1);
  }
  return Math.max(1, Number(instance.options?.rank ?? 1) || 1);
};

export const getPowerModifierCostPerRankDomain = (
  effect: Effect,
  effectOptions: EffectOptions,
  instance: ModifierInstance,
): number => {
  const configuredCost = instance.options?.costPerRank as number | undefined;
  if (configuredCost !== undefined) return configuredCost;

  const pricing = getPowerModifierPricingDomain(effect, instance);

  if (instance.modifierId !== "reacao") {
    return pricing.costPerRank;
  }

  const action = effectOptions.action ?? effect.action;
  if (action === "padrao") return 3;
  if (action === "livre") return 1;
  return pricing.costPerRank;
};

/** A new row is one separately priced enhancement. Modifier scope and the flat
 * loss stay inside that row; the floor never subsidizes the next effect. */
export function getEnhancedTraitCostBreakdown(
  effect: Effect,
  options: EffectOptions,
  modifiers: readonly ModifierInstance[],
) {
  if (effect.id !== ENHANCED_TRAIT_ID) return;
  const rows = readEnhancedBuildRows(options);
  if (!rows) return;
  const relevant = modifiers.filter(
    (entry) =>
      !isRemovableModifier(entry) &&
      entry.modifierId !== REDUCED_TRAIT_ID &&
      doesModifierApplyToEffectDomain(entry, effect.id),
  );
  return rows.map((row, index) => {
    const trait = findBuildTrait(row.traitId)!;
    const scopeKey = enhancedTraitScopeKey(row);
    const applicable = relevant.filter((entry) => {
      const target = entry.options?.enhancedTraitId;
      return typeof target === "string" && target
        ? target === scopeKey
        : !getPowerModifierIsFlatDomain(effect, entry) || index === 0;
    });
    const ranked = applicable.filter(
      (entry) => !getPowerModifierIsFlatDomain(effect, entry),
    );
    const price = Array.from({ length: row.rank }, (_, rankIndex) => {
      const step = ranked.reduce((sum, entry) => {
        const configuredRank = entry.options?.rank;
        const scopeCap =
          getPowerModifierRankBasisDomain(effect, entry) !== "effect" &&
          typeof entry.options?.enhancedTraitId === "string" &&
          entry.options.enhancedTraitId !== "" &&
          typeof configuredRank === "number"
            ? configuredRank
            : row.rank;
        return rankIndex < scopeCap
          ? sum + getPowerModifierCostPerRankDomain(effect, options, entry)
          : sum;
      }, 0);
      return priceEnhancedRank(trait.cost, 1, step);
    }).reduce((sum, cost) => sum + cost, 0);
    const flat = applicable
      .filter((entry) => getPowerModifierIsFlatDomain(effect, entry))
      .reduce(
        (total, entry) =>
          total + getPowerModifierCostPerRankDomain(effect, options, entry),
        0,
      );
    const discount = getReducedTraitDiscount(row);
    const gross = Math.ceil(
      price - Number.EPSILON * Math.max(1, price) * row.rank,
    );
    return {
      traitId: row.traitId,
      scopeKey,
      label: row.specialty ? trait.label + " · " + row.specialty : trait.label,
      gross,
      discount,
      flat,
      total: Math.max(1, gross + flat - discount),
    };
  });
}

/** Ranked costs before flat modifiers; band boundaries are coverage endpoints. */
export function getRankedEffectCostBreakdown(
  effect: Effect,
  options: EffectOptions,
  modifiers: readonly ModifierInstance[],
  fallbackRank: number,
) {
  const rank = options.rank ?? fallbackRank;
  const base = typeof options.ppCost === "number" ? options.ppCost : effect.baseCost;
  // Legacy non-positive overrides encode reciprocal rates (0 => 1:2).
  const position = base <= 0
    ? 1 - Math.min(5, 2 - base)
    : base >= 1 ? base - 1 : 1 - 1 / base;
  const steps = new Map<number, number>();
  let net = 0;
  for (const modifier of modifiers) {
    if (isRemovableModifier(modifier) ||
        getPowerModifierIsFlatDomain(effect, modifier) ||
        !doesModifierApplyToEffectDomain(modifier, effect.id)) continue;
    const coverage = Math.min(rank, getPowerModifierRankDomain(effect, options, modifier, rank));
    if (coverage <= 0) continue;
    const delta = getPowerModifierCostPerRankDomain(effect, options, modifier);
    net += delta;
    steps.set(coverage, (steps.get(coverage) ?? 0) + delta);
  }
  if (!steps.has(rank)) steps.set(rank, 0);
  let previous = 0;
  let whole = 0;
  let numerator = BigInt(0);
  let denominator = BigInt(1);
  const gcd = (left: bigint, right: bigint): bigint =>
    right === BigInt(0) ? left : gcd(right, left % right);
  const bands = [];
  for (const [end, delta] of [...steps].sort(([left], [right]) => left - right)) {
    const ranks = end - previous;
    const adjusted = position + net;
    const points = adjusted >= 0 ? adjusted + 1 : 1;
    const ranksPerPoint = adjusted >= 0 ? 1 : 1 - adjusted;
    if (ranks > 0) {
      bands.push({ ranks, points, ranksPerPoint });
      if (ranksPerPoint === 1) {
        whole += ranks * points;
      } else if (Number.isSafeInteger(ranks) && Number.isSafeInteger(ranksPerPoint)) {
        whole += Math.floor(ranks / ranksPerPoint);
        const remainder = ranks % ranksPerPoint;
        if (remainder !== 0) {
          const divisor = BigInt(ranksPerPoint);
          const common = gcd(denominator, divisor);
          numerator = numerator * (divisor / common) + BigInt(remainder) * (denominator / common);
          denominator *= divisor / common;
        }
      } else {
        whole += ranks / ranksPerPoint;
      }
    }
    previous = end;
    net -= delta;
  }
  const total = Number.isInteger(whole)
    ? whole + Number((numerator + denominator - BigInt(1)) / denominator)
    : Math.ceil(whole + Number(numerator) / Number(denominator));
  return { bands, total };
}

export const calculatePowerCostDomain = (
  selectedEffects: Effect[],
  selectedModifierInstances: ModifierInstance[],
  effectOptions: Record<string, EffectOptions>,
  fallbackRank: number = 1,
  allowRemovable: boolean = true,
): number => {
  if (selectedEffects.length === 0) return 0;

  const normalModifiers = selectedModifierInstances.filter(
    (instance) => !isRemovableModifier(instance),
  );
  const effectsCost = selectedEffects.reduce((acc, effect) => {
    const opts = effectOptions[effect.id] || {};
    const traitCosts = getEnhancedTraitCostBreakdown(
      effect,
      opts,
      normalModifiers.filter(
        (entry) =>
          !getPowerModifierIsFlatDomain(effect, entry) ||
          selectedEffects.find(
            (candidate) =>
              getPowerModifierIsFlatDomain(candidate, entry) &&
              doesModifierApplyToEffectDomain(entry, candidate.id),
          ) === effect,
      ),
    );
    if (traitCosts)
      return acc + traitCosts.reduce((sum, row) => sum + row.total, 0);
    return acc + getRankedEffectCostBreakdown(effect, opts, normalModifiers, fallbackRank).total;
  }, 0);

  const flatModifiersTotal = normalModifiers
    .flatMap((inst) => {
      const effect = selectedEffects.find(
        (candidate) =>
          getPowerModifierIsFlatDomain(candidate, inst) &&
          doesModifierApplyToEffectDomain(inst, candidate.id),
      );
      if (
        effect === undefined ||
        (effect.id === ENHANCED_TRAIT_ID &&
          readEnhancedBuildRows(effectOptions[effect.id] ?? {}))
      )
        return [];
      return [
        getPowerModifierCostPerRankDomain(
          effect,
          effectOptions[effect.id] ?? {},
          inst,
        ),
      ];
    })
    .reduce((sum, cost) => sum + cost, 0);

  const gross = Math.max(1, effectsCost + flatModifiersTotal);
  return allowRemovable
    ? applyRemovableDiscount(
        gross,
        getWholePowerRemovable(selectedEffects, selectedModifierInstances),
      )
    : gross;
};

export const DYNAMIC_ALTERNATE_MODIFIER_ID = "efeito-alternativo-dinamico";

// The slot budget excludes both switch fees and the whole-device discount.
export function calculateArrayMemberBudget(
  effects: Effect[],
  modifiers: ModifierInstance[],
  effectOptions: Record<string, EffectOptions>,
  rank: number,
): number {
  return calculatePowerCostDomain(
    effects,
    modifiers.filter(
      ({ modifierId }) => modifierId !== DYNAMIC_ALTERNATE_MODIFIER_ID,
    ),
    effectOptions,
    rank,
    false,
  );
}

export function calculateArrayPurchaseCost(
  effects: Effect[],
  modifiers: ModifierInstance[],
  effectOptions: Record<string, EffectOptions>,
  rank: number,
  alternatives: readonly Power[] = [],
): number {
  if (alternatives.length === 0) {
    return calculatePowerCostDomain(effects, modifiers, effectOptions, rank);
  }
  const baseDynamic = modifiers.some(
    (modifier) => modifier.modifierId === DYNAMIC_ALTERNATE_MODIFIER_ID,
  );
  const baseCost = calculateArrayMemberBudget(
    effects,
    modifiers,
    effectOptions,
    rank,
  );
  const alternativeCost = alternatives.reduce(
    (total, alternate) =>
      total +
      (alternate.modifiers.some(
        (modifier) => modifier.modifierId === DYNAMIC_ALTERNATE_MODIFIER_ID,
      )
        ? 2
        : 1),
    0,
  );
  const gross = baseCost + alternativeCost + (baseDynamic ? 1 : 0);
  return baseCost > 0
    ? applyRemovableDiscount(
        gross,
        getWholePowerRemovable(effects, modifiers, true),
      )
    : gross;
}

export const calculatePowerTotalCostDomain = (power: Power): number =>
  calculateArrayPurchaseCost(
    power.effects,
    power.modifiers,
    power.effectOptions ?? {},
    power.rank,
    power.alternatives,
  );
