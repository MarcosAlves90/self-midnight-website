import type { AdvantageInstance } from "./types";

export const SECOND_CHANCE_HAZARDS = {
  fall: "Queda",
  "heat": "Exposição ao calor",
  "cold": "Exposição ao frio",
  suffocation: "Sufocamento",
} as const;

export type SecondChanceHazard = keyof typeof SECOND_CHANCE_HAZARDS;

export const SECOND_CHANCE_MANEUVERS = {
  trip: "Derrubar",
  grab: "Agarrar",
  disarm: "Desarmar",
} as const;
export const SECOND_CHANCE_EFFECTS = {
  dano: "Dano",
  aflicao: "Aflição",
  enfraquecer: "Enfraquecer",
} as const;

export type SecondChanceCombatFocus =
  | { kind: "maneuver"; maneuver: keyof typeof SECOND_CHANCE_MANEUVERS }
  | { kind: "effect"; effectId: keyof typeof SECOND_CHANCE_EFFECTS; descriptor: string };

export function normalizeSecondChanceDescriptor(value: string): string {
  return value.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
}

export type SecondChanceFocus =
  | { kind: "hazard"; hazard: SecondChanceHazard }
  | { kind: "skill"; skillId: string }
  | SecondChanceCombatFocus;

export function secondChanceFocusKey(focus: SecondChanceFocus): string {
  switch (focus.kind) {
    case "skill": return `skill:${focus.skillId}`;
    case "hazard": return `hazard:${focus.hazard}`;
    case "maneuver": return `maneuver:${focus.maneuver}`;
    case "effect": return JSON.stringify(["effect", focus.effectId, normalizeSecondChanceDescriptor(focus.descriptor)]);
  }
}

export function isSecondChanceFocus(value: unknown): value is SecondChanceFocus {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  if (!Object.hasOwn(item, "kind")) return false;
  if (item.kind === "effect") {
    return Object.keys(item).length === 3 && Object.hasOwn(item, "effectId") &&
      typeof item.effectId === "string" && Object.hasOwn(SECOND_CHANCE_EFFECTS, item.effectId) &&
      Object.hasOwn(item, "descriptor") && typeof item.descriptor === "string" &&
      item.descriptor.trim() === item.descriptor && item.descriptor.length > 0 && item.descriptor.length <= 120;
  }
  if (Object.keys(item).length !== 2) return false;
  if (item.kind === "maneuver") return Object.hasOwn(item, "maneuver") &&
    typeof item.maneuver === "string" && Object.hasOwn(SECOND_CHANCE_MANEUVERS, item.maneuver);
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
  const entries = advantages?.filter((entry) => entry?.advantageId === "segunda_chance");
  return entries?.length === 1 && getSecondChanceFocuses(entries[0]).some(
    (stored) => secondChanceFocusKey(stored) === secondChanceFocusKey(focus),
  );
}

export function isSecondChanceCombatFocus(value: unknown): value is SecondChanceCombatFocus {
  return isSecondChanceFocus(value) && (value.kind === "effect" || value.kind === "maneuver");
}

export type SecondChanceCombatFact =
  | { kind: "maneuver"; maneuver: keyof typeof SECOND_CHANCE_MANEUVERS }
  | { kind: "effect"; effectId: keyof typeof SECOND_CHANCE_EFFECTS; sourceDescriptors: readonly string[] };

/** Purchase and approval are separate: the approving encounter owns the keys;
 * the authoritative server builds the event fact, never the rolling client. */
export function hasApprovedSecondChanceCombatFocus(
  advantages: readonly AdvantageInstance[] | undefined,
  gmApprovedFocuses: readonly SecondChanceCombatFocus[],
  fact: SecondChanceCombatFact,
): boolean {
  return gmApprovedFocuses.some((focus) => {
    if (!isSecondChanceCombatFocus(focus) || !hasSecondChanceFocus(advantages, focus)) return false;
    if (focus.kind === "maneuver")
      return fact.kind === "maneuver" && focus.maneuver === fact.maneuver;
    return fact.kind === "effect" && focus.effectId === fact.effectId &&
      fact.sourceDescriptors.some((descriptor) =>
        normalizeSecondChanceDescriptor(descriptor) === normalizeSecondChanceDescriptor(focus.descriptor));
  });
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
