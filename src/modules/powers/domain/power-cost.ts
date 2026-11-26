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

export const hasSupportedRemovableScope = (
  effects: Effect[],
  instance: ModifierInstance,
): boolean => {
  const targets = instance.appliesTo ?? instance.modifier.appliesTo;
  if (targets === undefined || targets.length === 0) return true;
  // Compatible with legacy entries selected from the only effect's card.
  return (
    effects.length === 1 && targets.length === 1 && targets[0] === effects[0].id
  );
};

export const calculateRemovableDiscount = (
  gross: number,
  modifier: ModifierInstance,
): number => {
  if (!Number.isSafeInteger(gross) || gross < 1) return 0;
  const mode = modifier.options?.removableMode;
  const indestructible = modifier.options?.indestructible;
  if (
    (mode !== undefined && mode !== "normal" && mode !== "easy") ||
    (indestructible !== undefined && typeof indestructible !== "boolean")
  )
    return 0;
  const perBlock = mode === "easy" ? 2 : 1;
  return Math.max(
    0,
    Math.ceil(gross / 5) * perBlock - (indestructible ? 1 : 0),
  );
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
    const effectRank = opts.rank ?? fallbackRank;
    const effectBaseCost =
      typeof opts.ppCost === "number" ? opts.ppCost : effect.baseCost;

    const modifiersTotal = normalModifiers
      .filter((inst) => {
        return (
          !getPowerModifierIsFlatDomain(effect, inst) &&
          doesModifierApplyToEffectDomain(inst, effect.id)
        );
      })
      .reduce((sum, inst) => {
        const modifierRank = getPowerModifierRankDomain(
          effect,
          opts,
          inst,
          effectRank,
        );

        return (
          sum +
          getPowerModifierCostPerRankDomain(effect, opts, inst) * modifierRank
        );
      }, 0);

    let effectBaseTotal = 0;

    if (effectBaseCost <= 0) {
      const ranksPerPoint = Math.min(5, Math.abs(effectBaseCost - 1) + 1);
      effectBaseTotal = Math.ceil(effectRank / ranksPerPoint);
    } else {
      effectBaseTotal = Math.ceil(effectBaseCost * effectRank);
    }

    return acc + effectBaseTotal + modifiersTotal;
  }, 0);

  const flatModifiersTotal = normalModifiers
    .flatMap((inst) => {
      const effect = selectedEffects.find(
        (candidate) =>
          getPowerModifierIsFlatDomain(candidate, inst) &&
          doesModifierApplyToEffectDomain(inst, candidate.id),
      );
      if (effect === undefined) return [];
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
  const removable = selectedModifierInstances.filter(isRemovableModifier);
  if (
    !allowRemovable ||
    removable.length !== 1 ||
    !hasSupportedRemovableScope(selectedEffects, removable[0])
  )
    return gross;
  return Math.max(1, gross - calculateRemovableDiscount(gross, removable[0]));
};

export const DYNAMIC_ALTERNATE_MODIFIER_ID = "efeito-alternativo-dinamico";

export function calculateArrayPurchaseCost(
  effects: Effect[],
  modifiers: ModifierInstance[],
  effectOptions: Record<string, EffectOptions>,
  rank: number,
  alternatives: readonly Power[] = [],
): number {
  const baseDynamic = modifiers.some(
    (modifier) => modifier.modifierId === DYNAMIC_ALTERNATE_MODIFIER_ID,
  );
  const baseCost = calculatePowerCostDomain(
    effects,
    alternatives.length
      ? modifiers.filter(
          (modifier) => modifier.modifierId !== DYNAMIC_ALTERNATE_MODIFIER_ID,
        )
      : modifiers,
    effectOptions,
    rank,
    alternatives.length === 0,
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
  return (
    baseCost + alternativeCost + (alternatives.length && baseDynamic ? 1 : 0)
  );
}

export const calculatePowerTotalCostDomain = (power: Power): number =>
  calculateArrayPurchaseCost(
    power.effects,
    power.modifiers,
    power.effectOptions ?? {},
    power.rank,
    power.alternatives,
  );
