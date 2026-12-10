import { CHARACTER_DEFENSE_IDS, type CharacterDefenseId, type CharacterDefenseValues, type DefenseManualBonuses } from "./types";

export const MAX_MANUAL_DEFENSE_BONUS = 9999;

export function isManualDefenseBonus(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && Math.abs(value) <= MAX_MANUAL_DEFENSE_BONUS;
}

export function isDefenseManualBonuses(value: unknown): value is DefenseManualBonuses {
  if (typeof value !== "object" || value === null) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return (prototype === null || prototype === Object.prototype) &&
    Object.entries(value).every(([key, modifier]) =>
      CHARACTER_DEFENSE_IDS.includes(key as CharacterDefenseId) && isManualDefenseBonus(modifier),
    );
}

/** Rules-first rollout: only enable writes in builds served after the new rules are live. */
export function manualDefenseBonusWritesEnabled(): boolean {
  return process.env.NEXT_PUBLIC_MANUAL_DEFENSE_BONUSES_ENABLED === "true";
}

export function assertManualDefenseBonusWrite(value: unknown, stored?: DefenseManualBonuses): void {
  if (value === undefined) return;
  if (!isDefenseManualBonuses(value)) throw new Error("Bônus manual de defesa inválido.");
  if (!manualDefenseBonusWritesEnabled() &&
      CHARACTER_DEFENSE_IDS.some((id) => value[id] !== stored?.[id])) {
    throw new Error("O bônus manual de defesa ainda não está disponível neste ambiente.");
  }
}

/** Accept the stored map from the same transaction as the rank write, never from the UI. */
export function reconcileDefenseManualBonuses(
  defenses: CharacterDefenseValues,
  storedDefenses: unknown,
): CharacterDefenseValues {
  const candidate = typeof storedDefenses === "object" && storedDefenses !== null
    ? (storedDefenses as { manualBonuses?: unknown }).manualBonuses
    : undefined;
  const stored = isDefenseManualBonuses(candidate) ? candidate : undefined;
  assertManualDefenseBonusWrite(defenses.manualBonuses, stored);
  if (defenses.manualBonuses === undefined && stored !== undefined) {
    return { ...defenses, manualBonuses: stored };
  }
  return defenses;
}

export function parseManualDefenseBonus(draft: string): number | undefined {
  const trimmed = draft.trim();
  if (trimmed === "") return 0;
  if (!/^[+-]?\d+$/.test(trimmed)) return undefined;
  const value = Number(trimmed);
  return isManualDefenseBonus(value) ? (value || 0) : undefined;
}
