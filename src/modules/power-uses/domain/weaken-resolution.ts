import type { SavingThrowKind } from "../../combat-resolution";
import { isWeakenedTraitRecoveryPolicy } from "../../session-state";
import { countModifierApplications, type Power } from "../../powers";

export const WEAKEN_EFFECT_ID = "enfraquecer";
export const INCURABLE_MODIFIER_ID = "incuravel";
export const CONCENTRATION_WEAKEN_MODIFIER_ID = "concentracao-enfraquecer";
export const AFFECTS_INSUBSTANTIAL_MODIFIER_ID = "afeta-intangivel";

export function validateWeakenedTraitRecoveryPolicyField(value: object): void {
  if (
    !Object.prototype.hasOwnProperty.call(value, "recoveryPolicy") &&
    "recoveryPolicy" in value
  ) {
    throw new Error("weaken recovery policy fields must be own properties");
  }

  const recoveryPolicy = (value as { recoveryPolicy?: unknown }).recoveryPolicy;
  if (
    recoveryPolicy !== undefined &&
    !isWeakenedTraitRecoveryPolicy(recoveryPolicy)
  ) {
    throw new Error("weaken recovery policy is invalid");
  }
}

function hasModifierForEffect(
  power: Power,
  effectId: string,
  modifierId: string,
): boolean {
  return power.modifiers.some((modifier) => {
    if (modifier.modifierId !== modifierId) return false;
    const appliesTo = modifier.appliesTo ?? modifier.modifier.appliesTo;
    return appliesTo === undefined || appliesTo.includes(effectId);
  });
}

export function getWeakenResistance(
  power: Power,
  effectId: string,
): SavingThrowKind {
  const options = power.effectOptions?.[effectId];
  const configured = options?.enfraquecerResistencia;
  if (configured === undefined) return "fortitude";
  if (configured !== "fortitude" && configured !== "vontade") {
    throw new Error("weaken resistance must be fortitude or vontade");
  }
  if (
    configured === "vontade" &&
    !hasModifierForEffect(power, effectId, "resistencia-alternativa")
  ) {
    throw new Error(
      "weaken alternate resistance requires resistencia-alternativa",
    );
  }
  return configured;
}

export function getWeakenEffectiveRank(
  power: Power,
  effectId: string,
  rank: number,
  targetIsInsubstantial = false,
): number {
  if (!Number.isInteger(rank) || rank < 0) {
    throw new Error("weaken rank must be a non-negative integer");
  }
  if (typeof targetIsInsubstantial !== "boolean") {
    throw new Error("weaken target insubstantial flag must be boolean");
  }
  if (!targetIsInsubstantial) return rank;

  const applications = countModifierApplications(
    power.modifiers,
    effectId,
    AFFECTS_INSUBSTANTIAL_MODIFIER_ID,
  );
  if (applications < 1) {
    throw new Error("weaken insubstantial target requires afeta-intangivel");
  }
  if (applications > 2) {
    throw new Error(
      "weaken insubstantial target requires one or two afeta-intangivel applications",
    );
  }
  return applications === 1 ? Math.floor(rank / 2) : rank;
}

export function getWeakenDifficulty(rank: number, resistanceBonus = 0) {
  if (!Number.isInteger(rank) || rank < 0) {
    throw new Error("weaken rank must be a non-negative integer");
  }
  return {
    label: "CD de Enfraquecer",
    value: rank + 10 + resistanceBonus,
    kind: "cd" as const,
  };
}

export function getWeakenedTraitId(
  powerId: string,
  effectId: string,
  traitId: string,
): string {
  return `power:${powerId}:effect:${effectId}:trait:${traitId}`;
}

export function getWeakenLoss(
  difficulty: number,
  checkTotal: number,
  maximum: number,
  alreadyLost: number,
): number {
  return Math.min(
    Math.max(0, difficulty - checkTotal),
    Math.max(0, maximum - alreadyLost),
  );
}
