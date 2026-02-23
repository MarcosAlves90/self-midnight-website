import { Effect, Modifier } from "../domain/types";

export const filterModifiersForEffects = (
  modifiers: Modifier[],
  searchTerm: string,
  selectedEffects: Effect[],
): Modifier[] => {
  const q = searchTerm.toLowerCase();

  return modifiers.filter((modifier) => {
    const matchesQuery =
      modifier.name.toLowerCase().includes(q) ||
      modifier.description.toLowerCase().includes(q);

    const appliesToSelectedEffects =
      !modifier.appliesTo ||
      modifier.appliesTo.some((effectId) =>
        selectedEffects.some((selectedEffect) => selectedEffect.id === effectId),
      );

    return matchesQuery && appliesToSelectedEffects;
  });
};
