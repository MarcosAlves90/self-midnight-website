import type { ModifierInstance } from "./types";

function getModifierApplicationCount(instance: ModifierInstance): number {
  const configuredRank = instance.options?.rank;
  if (configuredRank === undefined) return 1;

  const rank = Number(configuredRank);
  return Number.isInteger(rank) && rank > 0 ? rank : 1;
}

export function countModifierApplications(
  modifiers: readonly ModifierInstance[],
  effectId: string,
  modifierId: string,
): number {
  return modifiers.reduce((count, instance) => {
    if (instance.modifierId !== modifierId) return count;
    const targets = instance.appliesTo ?? instance.modifier.appliesTo;
    if (targets !== undefined && !targets.includes(effectId)) return count;
    return count + getModifierApplicationCount(instance);
  }, 0);
}

export function getAfflictionMaximumDegree(
  limitedDegreeApplications: number,
): number {
  return Math.max(1, 3 - Math.min(2, limitedDegreeApplications));
}
