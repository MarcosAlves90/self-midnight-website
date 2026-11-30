import { countModifierApplications, getPowerEffectProfile, type Power } from "../../powers";

export const INCREASED_DURATION_MODIFIER_ID = "duracao-aumentada";
export const AFFLICTION_CONCENTRATION_MODIFIER_ID = "concentracao-aflicao";
export const WEAKEN_CONCENTRATION_MODIFIER_ID = "concentracao-enfraquecer";

/** Deluxe pp. 149, 187, 193: generic Increased Duration and the effect-specific
 * extras are equivalent for these instant effects; charging both is invalid. */
export function countAttackConcentrationApplications(power: Power, effectId: string): number {
  const named = effectId === "aflicao" ? AFFLICTION_CONCENTRATION_MODIFIER_ID :
    effectId === "enfraquecer" ? WEAKEN_CONCENTRATION_MODIFIER_ID : undefined;
  if (!named) return 0;
  const duration = countModifierApplications(power.modifiers, effectId, INCREASED_DURATION_MODIFIER_ID);
  if (duration && getPowerEffectProfile(power, effectId).effect.duration !== "instantaneo")
    throw new Error("Duração Aumentada para Concentração exige um efeito originalmente instantâneo.");
  return duration + countModifierApplications(power.modifiers, effectId, named);
}
