/** Rules shared by future sheet and encounter commands. Deluxe Handbook pp. 134–135, 137–141. */
export const FORTUNE_ADVANTAGES = {
  beginnersLuck: "sortudo_iniciante",
  inspire: "inspiracao",
  leadership: "lideranca",
  ultimateEffort: "esforco_supremo",
  extraordinaryEffort: "esforco_extraordinario",
} as const;

export const ULTIMATE_RESISTANCE_DEFENSES = [
  "esquiva",
  "aparar",
  "fortitude",
  "resistencia",
  "vontade",
] as const;

export type UltimateResistanceDefense = (typeof ULTIMATE_RESISTANCE_DEFENSES)[number];

/** Finite Handbook examples. Other GM-approved customs are not automated. */
export type UltimateEffortFocus =
  | { kind: "aim" }
  | { kind: "resistance"; defense: UltimateResistanceDefense }
  | { kind: "skill"; skillId: string };

export function parseUltimateEffortFocus(value: unknown): UltimateEffortFocus | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const input = value as Record<string, unknown>;
  if (!Object.hasOwn(input, "kind")) return undefined;
  if (input.kind === "aim" && Object.keys(input).length === 1) return { kind: "aim" };
  if (input.kind === "skill" && Object.keys(input).length === 2 &&
    Object.hasOwn(input, "skillId") && typeof input.skillId === "string" &&
    input.skillId.length > 0 && input.skillId.length <= 250 && input.skillId === input.skillId.trim()
  ) return { kind: "skill", skillId: input.skillId };
  if (input.kind === "resistance" && Object.keys(input).length === 2 &&
    Object.hasOwn(input, "defense") && ULTIMATE_RESISTANCE_DEFENSES.some((defense) => defense === input.defense)
  ) return { kind: "resistance", defense: input.defense as UltimateResistanceDefense };
  return undefined;
}

export function ultimateEffortFocusKey(focus: UltimateEffortFocus): string {
  if (focus.kind === "skill") return "skill:" + focus.skillId;
  if (focus.kind === "resistance") return "resistance:" + focus.defense;
  return "aim";
}

/** Ranks from the sheet, before scene modifiers. Zero covers normally trained-only skills. */
export function getBeginnersLuckTemporaryRanks(baseRanks: number): 0 | 5 {
  return Number.isSafeInteger(baseRanks) && baseRanks >= 0 && baseRanks <= 4 ? 5 : 0;
}

export function isLeadershipConditionId(value: string): boolean {
  return ["tonto", "dazed", "fatigado", "fatigued", "atordoado", "stunned"].includes(value);
}

export function isUltimateEffortFocusSelection(
  value: unknown, ranks: number, knownSkillIds?: ReadonlySet<string>,
): value is UltimateEffortFocus[] {
  if (!Array.isArray(value) || !Number.isSafeInteger(ranks) || ranks < 1 || value.length > ranks) return false;
  const distinct = new Set<string>();
  for (const item of value) {
    const focus = parseUltimateEffortFocus(item);
    if (!focus || (focus.kind === "skill" && knownSkillIds && !knownSkillIds.has(focus.skillId))) return false;
    const key = ultimateEffortFocusKey(focus);
    if (distinct.has(key)) return false;
    distinct.add(key);
  }
  return true;
}

export function getPurchasedUltimateEffortFocuses(
  advantages: readonly { advantageId: string; ranks: number; ultimateEffortFocuses?: unknown }[],
): UltimateEffortFocus[] {
  const records = advantages.filter((entry) => entry.advantageId === FORTUNE_ADVANTAGES.ultimateEffort);
  if (records.length !== 1) return [];
  const { ranks, ultimateEffortFocuses } = records[0];
  return isUltimateEffortFocusSelection(ultimateEffortFocuses, ranks)
    ? ultimateEffortFocuses.map((focus) => ({ ...focus }))
    : [];
}
