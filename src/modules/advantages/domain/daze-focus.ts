import type { AdvantageInstance } from "./types";

export const DAZE_SKILLS = ["ENGANACAO", "INTIMIDACAO"] as const;
export type DazeSkillId = (typeof DAZE_SKILLS)[number];

export function isDazeSkillId(value: unknown): value is DazeSkillId {
  return value === "ENGANACAO" || value === "INTIMIDACAO";
}

export function isDazeFocusSelection(value: unknown, ranks: unknown): value is DazeSkillId[] {
  return typeof ranks === "number" && Number.isInteger(ranks) && ranks >= 1 && ranks <= 2 &&
    Array.isArray(value) && value.length <= ranks &&
    Array.from(value).every(isDazeSkillId) && new Set(value).size === value.length;
}

/** One declared skill per purchased rank; unconfigured legacy ranks are not an entitlement. */
export function getDazeSkills(advantages: readonly AdvantageInstance[]): ReadonlySet<DazeSkillId> {
  const entries = advantages.filter((entry) => entry.advantageId === "atordoar");
  if (entries.length !== 1) return new Set();
  const [entry] = entries;
  return new Set(isDazeFocusSelection(entry.dazeSkillIds, entry.ranks) ? entry.dazeSkillIds : []);
}

export const DAZE_SKILL_LABELS: Readonly<Record<DazeSkillId, string>> = {
  ENGANACAO: "Enganação",
  INTIMIDACAO: "Intimidação",
};
