import type { Effect, EffectOptions, ModifierInstance, Power } from "../domain/types";

export function rankForBuilderEffects(
  effects: readonly Effect[], options: Record<string, EffectOptions>, fallback: number,
): number {
  return effects.length ? Math.max(...effects.map(({ id }) => {
    const rank = options[id]?.rank;
    return typeof rank === "number" && rank > 0 ? rank : fallback;
  })) : fallback;
}

export function pruneBuilderEffectSettings(
  modifiers: readonly ModifierInstance[], remaining: ReadonlySet<string>,
): ModifierInstance[] {
  return modifiers.flatMap((entry) => {
    const applies = entry.appliesTo ?? entry.modifier.appliesTo;
    if (!applies?.length) return [entry];
    const surviving = applies.filter((id) => remaining.has(id));
    if (!surviving.length) return [];
    return surviving.length === applies.length ? [entry] : [{ ...entry, appliesTo: surviving }];
  });
}

export function pruneBuilderEffect(member: Power, removedId: string): Partial<Power> {
  const effects = member.effects.filter(({ id }) => id !== removedId);
  const remaining = new Set(effects.map(({ id }) => id));
  const effectOptions = Object.fromEntries(Object.entries(member.effectOptions ?? {})
    .filter(([id]) => remaining.has(id)));
  const effectDescriptors = Object.fromEntries(Object.entries(member.effectDescriptors ?? {})
    .filter(([id]) => remaining.has(id)));
  return {
    effects, effectOptions, effectDescriptors,
    rank: rankForBuilderEffects(effects, effectOptions, member.rank || 1),
    modifiers: pruneBuilderEffectSettings(member.modifiers, remaining),
  };
}
