import type { CharacterToughnessProjection } from "./types";

// Deluxe Hero's Handbook p. 25: combine the effective ranks, not their PP costs.
export function getDefensePairLimitExcesses(
  projection: CharacterToughnessProjection,
  powerLevel: number,
) {
  const { defenses, total: toughness } = projection;
  const limit = powerLevel * 2;
  const pairs = [
    ["esquiva+resistencia", defenses.esquiva.total + toughness],
    ["aparar+resistencia", defenses.aparar.total + toughness],
    ["fortitude+vontade", defenses.fortitude.total + defenses.vontade.total],
  ] as const;
  return pairs.flatMap(([pair, actual]) =>
    actual > limit ? [{ path: `defenses.${pair}`, actual, limit }] : [],
  );
}
