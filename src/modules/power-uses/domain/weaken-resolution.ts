import type { SavingThrowKind } from "../../combat-resolution";
import type { Power } from "../../powers";

export const WEAKEN_EFFECT_ID = "enfraquecer";
export const INCURABLE_MODIFIER_ID = "incuravel";
export const CONCENTRATION_WEAKEN_MODIFIER_ID = "concentracao-enfraquecer";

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

export function getWeakenDifficulty(rank: number) {
  if (!Number.isInteger(rank) || rank <= 0) {
    throw new Error("weaken rank must be a positive integer");
  }
  return {
    label: "CD de Enfraquecer",
    value: rank + 10,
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
