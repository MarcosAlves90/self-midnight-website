import { Effect, EffectOptions, ModifierInstance, Power } from "./types";

export const calculatePowerCostDomain = (
  selectedEffects: Effect[],
  selectedModifierInstances: ModifierInstance[],
  effectOptions: Record<string, EffectOptions>,
  fallbackRank: number = 1,
): number => {
  if (selectedEffects.length === 0) return 0;

  const effectsCost = selectedEffects.reduce((acc, effect) => {
    const opts = effectOptions[effect.id] || {};
    const effectRank = opts.rank ?? fallbackRank;
    const effectBaseCost =
      typeof opts.ppCost === "number" ? opts.ppCost : effect.baseCost;

    const costPerRankFromModifiers = selectedModifierInstances
      .filter((inst) => {
        if (inst.modifier.isFlat) return false;

        const targets = inst.appliesTo || inst.modifier.appliesTo;
        if (!targets || targets.length === 0) return true;
        return targets.includes(effect.id);
      })
      .reduce((sum, inst) => {
        return (
          sum +
          ((inst.options?.costPerRank as number) ?? inst.modifier.costPerRank)
        );
      }, 0);

    const totalCostPerRank = effectBaseCost + costPerRankFromModifiers;
    let effectTotal = 0;

    if (totalCostPerRank <= 0) {
      const ranksPerPoint = Math.min(5, Math.abs(totalCostPerRank - 1) + 1);
      effectTotal = Math.ceil(effectRank / ranksPerPoint);
    } else {
      effectTotal = Math.ceil(totalCostPerRank * effectRank);
    }

    return acc + effectTotal;
  }, 0);

  const flatModifiersTotal = selectedModifierInstances
    .filter((inst) => inst.modifier.isFlat)
    .reduce((sum, inst) => {
      return (
        sum +
        ((inst.options?.costPerRank as number) ?? inst.modifier.costPerRank)
      );
    }, 0);

  return Math.max(1, effectsCost + flatModifiersTotal);
};

export const calculatePowerTotalCostDomain = (power: Power): number => {
  const baseCost = calculatePowerCostDomain(
    power.effects,
    power.modifiers,
    power.effectOptions || {},
    power.rank,
  );

  const alternativesCost = power.alternatives?.length || 0;
  return baseCost + alternativesCost;
};
