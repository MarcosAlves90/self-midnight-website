import { countModifierApplications, type Power } from "../../powers";

export const MULTIATTACK_MODIFIER_ID = "multiataque";

export function getMultiattackResistanceBonus(
  power: Power,
  effectId: string,
  attackDegree: number,
): number {
  if (
    countModifierApplications(
      power.modifiers,
      effectId,
      MULTIATTACK_MODIFIER_ID,
    ) === 0
  ) {
    return 0;
  }
  if (!Number.isInteger(attackDegree) || attackDegree < 1) {
    throw new Error("multiattack attack degree must be a positive integer");
  }
  if (attackDegree >= 3) return 5;
  return attackDegree === 2 ? 2 : 0;
}
