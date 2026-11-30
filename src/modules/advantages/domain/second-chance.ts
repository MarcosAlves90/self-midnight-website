import type { AdvantageInstance } from "./types";

export const SECOND_CHANCE_HAZARDS = {
  fall: "Queda",
  "heat": "Exposição ao calor",
  "cold": "Exposição ao frio",
  suffocation: "Sufocamento",
} as const;

export type SecondChanceHazard = keyof typeof SECOND_CHANCE_HAZARDS;
export type SecondChanceFocus =
  | { kind: "hazard"; hazard: SecondChanceHazard }
  | { kind: "skill"; skillId: string };

export function secondChanceFocusKey(focus: SecondChanceFocus): string {
  return focus.kind === "skill" ? `skill:${focus.skillId}` : `hazard:${focus.hazard}`;
}

export function isSecondChanceFocus(value: unknown): value is SecondChanceFocus {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  if (Object.keys(item).length !== 2 || !Object.hasOwn(item, "kind")) return false;
  return item.kind === "skill"
    ? Object.hasOwn(item, "skillId") && typeof item.skillId === "string" &&
      item.skillId.trim() === item.skillId && item.skillId.length > 0 && item.skillId.length <= 160
    : item.kind === "hazard" && Object.hasOwn(item, "hazard") &&
      typeof item.hazard === "string" && Object.hasOwn(SECOND_CHANCE_HAZARDS, item.hazard);
}

export function isSecondChanceFocusSelection(value: unknown, ranks: unknown): value is SecondChanceFocus[] {
  return typeof ranks === "number" && Number.isSafeInteger(ranks) && ranks > 0 &&
    Array.isArray(value) && value.length <= ranks && Array.from(value).every(isSecondChanceFocus) &&
    new Set(value.map(secondChanceFocusKey)).size === value.length;
}

export function getSecondChanceFocuses(entry: AdvantageInstance): readonly SecondChanceFocus[] {
  return entry.advantageId === "segunda_chance" && isSecondChanceFocusSelection(entry.secondChanceFocuses, entry.ranks)
    ? entry.secondChanceFocuses : [];
}

export function hasSecondChanceFocus(advantages: readonly AdvantageInstance[] | undefined, focus: SecondChanceFocus): boolean {
  const entries = advantages?.filter((entry) => entry.advantageId === "segunda_chance");
  return entries?.length === 1 && getSecondChanceFocuses(entries[0]).some(
    (stored) => secondChanceFocusKey(stored) === secondChanceFocusKey(focus),
  );
}

/** The same check, with the same modifiers and target; no extra retry and no Hero Point. */
export function resolveSecondChance<T>(
  enabled: boolean,
  resolve: () => T,
  getCheck: (attempt: T) => { total: number; failed: boolean } | undefined,
): { result: T; reroll?: { first: number; second: number } } {
  const initial = resolve();
  const first = getCheck(initial);
  if (!enabled || first === undefined || !first.failed) return { result: initial };
  const retry = resolve();
  const second = getCheck(retry);
  if (second === undefined) return { result: initial };
  return {
    result: !second.failed || second.total > first.total ? retry : initial,
    reroll: { first: first.total, second: second.total },
  };
}
