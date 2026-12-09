import type { Attribute } from "@/lib/types/character";
import { checkedAdd, checkedMultiply, checkedSum, PrecisionOverflowError } from "@/lib/checked-arithmetic";
import { getConstructAbilitySemantics } from "./construct-ability-semantics";
import { CONSTRUCT_BUYBACK_ABILITIES, type CharacterConstructProfile, type ConstructBuybackAbility } from "./types";

export type { ConstructBuybackAbility } from "./types";

/** The former placeholder must never count as an already purchased rank. */
export function purchaseConstructAbility(
  profile: CharacterConstructProfile,
  attributes: readonly Attribute[],
  id: ConstructBuybackAbility,
): { constructProfile: CharacterConstructProfile; attributes: Attribute[] } | undefined {
  const semantics = getConstructAbilitySemantics(profile);
  if (!semantics || !semantics.absentAbilityIds.includes(id) ||
      !(CONSTRUCT_BUYBACK_ABILITIES[semantics.basePair] as readonly string[]).includes(id) ||
      attributes.filter((attr) => attr.id === id).length !== 1) return undefined;
  const nextAttributes = attributes.map((attr) => attr.id === id ? { ...attr, value: -4, bonus: 0 } : attr);
  const restoredAbilities = [...(profile.restoredAbilities ?? []), id];
  const pending = new Set<string>(semantics.absentAbilityIds.filter((absent) => absent !== id));
  try {
    checkedSum(nextAttributes.filter((attr) => !pending.has(attr.id)).map((attr) =>
      checkedMultiply(restoredAbilities.some((restored) => restored === attr.id) ? checkedAdd(attr.value, 5) : attr.value, 2),
    ));
  } catch (error) {
    if (error instanceof PrecisionOverflowError) return undefined;
    throw error;
  }
  return { constructProfile: { ...profile, restoredAbilities }, attributes: nextAttributes };
}
