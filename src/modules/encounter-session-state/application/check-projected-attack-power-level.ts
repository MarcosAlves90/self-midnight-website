import { getPowerLevelCheckedAttackAdvantage } from "@/modules/advantages/domain/combat-advantage-profile";
import { getEnhancedTraitRank } from "@/modules/power-uses/domain/enhanced-trait-session";
import type { SessionState } from "@/modules/session-state";

type PurchasedAttack = Parameters<typeof getPowerLevelCheckedAttackAdvantage>[0];

export function getProjectedAttackAbilityBonus(
  session: SessionState,
  participantId: string,
  range: PurchasedAttack["range"],
): number {
  return getEnhancedTraitRank(session, participantId, "ability", range === "close" ? "LUT" : "DES");
}

/** Handbook pp. 25, 158–159: an active purchased Enhanced Trait is subject to
 * PL. It enters the cap here and the actual roll only via session modifiers.
 * Circumstances and Weaken never enter this purchased-rank comparison. */
export function getProjectedPowerLevelCheckedAttackAdvantage(
  session: SessionState,
  participantId: string,
  input: PurchasedAttack,
) {
  const enhanced = getProjectedAttackAbilityBonus(session, participantId, input.range);
  const projected = input.permanentAttackBonus + enhanced;
  if (enhanced !== 0 && (!Number.isSafeInteger(input.powerLevel) || input.powerLevel < 1 ||
      projected + input.effectRank > 2 * input.powerLevel))
    throw new Error("O aumento excede o Nível de Poder de um ataque direto da ficha.");
  return getPowerLevelCheckedAttackAdvantage({ ...input, permanentAttackBonus: projected });
}
