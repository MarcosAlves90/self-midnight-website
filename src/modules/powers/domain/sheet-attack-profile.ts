import { getGeneralAttackAdvantage } from "@/modules/advantages/domain/combat-advantage-profile";
import type { CharacterBudgetInput } from "@/modules/character-build/domain/types";
import { countModifierApplications } from "./modifier-applications";
import type { Power, RangeType } from "./types";

type AttackSkill = CharacterBudgetInput["skills"][number];
type AttackSheet = Pick<
  CharacterBudgetInput,
  "attributes" | "skills" | "advantages"
>;

export function getAttackProfileSkills<T extends AttackSkill>(
  skills: T[],
  range: RangeType,
): T[] {
  const template =
    range === "perto"
      ? "COMBATE_CORPO_A_CORPO"
      : range === "distancia"
        ? "COMBATE_DISTANCIA"
        : undefined;
  if (!template) return [];
  return skills.filter(
    (skill) =>
      skill.isTemplate !== true &&
      typeof skill.id === "string" &&
      skill.id.length > 0 &&
      skill.parentId === template &&
      typeof skill.specialization === "string" &&
      skill.specialization.trim() !== "",
  );
}

/** A declared sheet profile, not a situational attack roll. No link is guessed. */
export function getSheetAttackProfileBonus(
  sheet: AttackSheet,
  power: Power,
  effectId: string,
  range: RangeType,
): number | undefined {
  const selected = power.effectOptions?.[effectId]?.attackProfileSkillId;
  if (range !== "perto" && range !== "distancia") return;
  if (selected !== null && (typeof selected !== "string" || !selected.trim()))
    return;

  const attribute = range === "perto" ? "LUT" : "DES";
  const base = sheet.attributes.find(({ id }) => id === attribute)?.value;
  if (base === undefined || !Number.isSafeInteger(base)) return;

  let skillBonus = 0;
  if (selected !== null) {
    const matching = getAttackProfileSkills(sheet.skills, range).filter(
      ({ id }) => id === selected,
    );
    if (matching.length !== 1) return;
    const { value = 0, others = 0 } = matching[0];
    if (
      !Number.isSafeInteger(value) ||
      value < 0 ||
      !Number.isSafeInteger(others)
    )
      return;
    skillBonus = value + others;
    if (!Number.isSafeInteger(skillBonus)) return;
  }
  const accurate =
    countModifierApplications(power.modifiers, effectId, "acurado") * 2;
  const advantage =
    getGeneralAttackAdvantage(
      sheet.advantages,
      range === "perto" ? "close" : "ranged",
    )?.value ?? 0;
  const bonus = base + skillBonus + accurate + advantage;
  return Number.isSafeInteger(bonus) ? bonus : undefined;
}
