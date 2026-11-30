import type { AdvantageInstance } from "./types";
import type { CheckModifier } from "../../check-resolution";

export type RolledAttackRange = "close" | "ranged";
export type PreciseAttackFocus =
  | "close-cover"
  | "close-concealment"
  | "ranged-cover"
  | "ranged-concealment";

export interface ImprovedCriticalAttack {
  powerId: string;
  effectId: string;
}

const GENERAL_ATTACK = {
  close: { id: "ataque_corpo_a_corpo", label: "Ataque Corpo a Corpo" },
  ranged: { id: "ataque_a_distancia", label: "Ataque à Distância" },
} as const;

const PRECISE_FOCUSES: ReadonlySet<string> = new Set([
  "close-cover",
  "close-concealment",
  "ranged-cover",
  "ranged-concealment",
]);

export function isImprovedCriticalAttack(value: unknown): value is ImprovedCriticalAttack {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const object = value as Record<string, unknown>;
  return Object.keys(object).length === 2 &&
    Object.hasOwn(object, "powerId") && Object.hasOwn(object, "effectId") &&
    typeof object.powerId === "string" && object.powerId.trim() !== "" &&
    typeof object.effectId === "string" && object.effectId.trim() !== "";
}

export function isPreciseAttackFocusSelection(
  value: unknown,
  ranks: number,
): value is PreciseAttackFocus[] {
  return Array.isArray(value) && value.length <= Math.min(ranks, 4) &&
    new Set(value).size === value.length &&
    value.every((focus) => typeof focus === "string" && PRECISE_FOCUSES.has(focus));
}

function validRanks(value: number): number {
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

export function getGeneralAttackAdvantage(
  advantages: readonly AdvantageInstance[] | undefined,
  range: RolledAttackRange,
): CheckModifier | undefined {
  const profile = GENERAL_ATTACK[range];
  const rank = (advantages ?? []).reduce(
    (best, entry) => entry.advantageId === profile.id
      ? Math.max(best, validRanks(entry.ranks))
      : best,
    0,
  );
  return rank > 0 ? { label: profile.label, value: rank } : undefined;
}

/** Handbook p.25: only permanent attack/effect ranks, never scene modifiers. */
export function getPowerLevelCheckedAttackAdvantage(input: {
  advantages: readonly AdvantageInstance[] | undefined;
  range: RolledAttackRange;
  permanentAttackBonus: number;
  effectRank: number;
  powerLevel: number;
}): CheckModifier | undefined {
  const modifier = getGeneralAttackAdvantage(input.advantages, input.range);
  if (!modifier) return undefined;
  if (
    !Number.isSafeInteger(input.powerLevel) ||
    input.powerLevel < 1 ||
    input.permanentAttackBonus + modifier.value + input.effectRank > 2 * input.powerLevel
  )
    throw new Error("O bônus de ataque mais a graduação do efeito excede 2 × o Nível de Poder.");
  return modifier;
}

export function getImprovedCriticalThreatMinimum(
  advantages: readonly AdvantageInstance[] | undefined,
  attack: ImprovedCriticalAttack,
): 16 | 17 | 18 | 19 | 20 {
  let ranks = 0;
  for (const entry of advantages ?? []) {
    if (
      entry.advantageId === "critico_aprimorado" &&
      entry.improvedCriticalAttack?.powerId === attack.powerId &&
      entry.improvedCriticalAttack.effectId === attack.effectId
    ) {
      ranks = Math.min(4, ranks + validRanks(entry.ranks));
    }
  }
  return (20 - ranks) as 16 | 17 | 18 | 19 | 20;
}

export function getPreciseAttackFocuses(
  advantages: readonly AdvantageInstance[] | undefined,
): ReadonlySet<PreciseAttackFocus> {
  const result = new Set<PreciseAttackFocus>();
  for (const entry of advantages ?? []) {
    if (entry.advantageId !== "ataque_preciso") continue;
    if (!Array.isArray(entry.preciseAttackFocuses)) continue;
    const max = Math.min(validRanks(entry.ranks), 4);
    const unique = new Set(
      entry.preciseAttackFocuses.filter((choice) => PRECISE_FOCUSES.has(choice)),
    );
    for (const choice of [...unique].slice(0, max)) result.add(choice);
  }
  return result;
}


/** Applies only to an actual Dodge resistance against Area (Handbook p.135). */
export function getAreaEvasionModifier(
  advantages: readonly AdvantageInstance[] | undefined,
): CheckModifier | undefined {
  const evasion = advantages?.filter((a) => a.advantageId === "esquiva_aprimorada");
  const value = evasion?.some(({ ranks }) => ranks === 2) ? 5
    : evasion?.some(({ ranks }) => ranks === 1) ? 2 : 0;
  return value === 0 ? undefined : { label: "Evasão", value };
}
