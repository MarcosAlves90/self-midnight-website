import type { Skill } from "@/lib/types/character";
import type { AdvantageInstance } from "./types";

export const FASCINATE_SKILLS = { ENGANACAO: "Enganação", INTIMIDACAO: "Intimidação", PERSUASAO: "Persuasão" } as const;
export type FascinateSkill = keyof typeof FASCINATE_SKILLS;
export type FascinateChoice = { skillId: FascinateSkill } | { expertise: string };

export function isFascinateSkill(value: unknown): value is FascinateSkill {
  return typeof value === "string" && Object.hasOwn(FASCINATE_SKILLS, value);
}
export function isFascinateSkillOnSheet(skill: Skill): boolean {
  return isFascinateSkill(skill.id) ||
    (skill.parentId === "ESPECIALIDADE" && !skill.isTemplate && !!skill.specialization?.trim());
}
export function isFascinateFocusSelection(value: unknown, ranks: unknown, skills: ReadonlySet<string>): value is string[] {
  return typeof ranks === "number" && Number.isSafeInteger(ranks) && ranks > 0 &&
    Array.isArray(value) && value.length <= ranks &&
    Array.from(value).every((item) => typeof item === "string" && skills.has(item)) &&
    new Set(value).size === value.length;
}
export function getFascinateSkillIds(advantage: AdvantageInstance, skills: readonly Skill[]): readonly string[] {
  const allowed = new Set(skills.filter(isFascinateSkillOnSheet).map(({ id }) => id));
  Object.keys(FASCINATE_SKILLS).forEach((id) => allowed.add(id));
  return advantage.advantageId === "fascinar" && isFascinateFocusSelection(advantage.fascinateSkillIds, advantage.ranks, allowed)
    ? advantage.fascinateSkillIds : [];
}
