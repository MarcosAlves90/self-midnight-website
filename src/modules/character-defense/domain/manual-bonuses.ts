import { CHARACTER_DEFENSE_IDS, type CharacterDefenseId, type DefenseManualBonuses } from "./types";

export const MAX_MANUAL_DEFENSE_BONUS = 9999;

export function isManualDefenseBonus(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && Math.abs(value) <= MAX_MANUAL_DEFENSE_BONUS;
}

export function isDefenseManualBonuses(value: unknown): value is DefenseManualBonuses {
  return typeof value === "object" && value !== null && !Array.isArray(value) &&
    Object.entries(value).every(([key, modifier]) =>
      CHARACTER_DEFENSE_IDS.includes(key as CharacterDefenseId) && isManualDefenseBonus(modifier),
    );
}

export function parseManualDefenseBonus(draft: string): number | undefined {
  const trimmed = draft.trim();
  if (trimmed === "") return 0;
  if (!/^[+-]?\d+$/.test(trimmed)) return undefined;
  const value = Number(trimmed);
  return isManualDefenseBonus(value) ? (value || 0) : undefined;
}
