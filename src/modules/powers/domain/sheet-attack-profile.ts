import { getGeneralAttackAdvantage } from "@/modules/advantages/domain/combat-advantage-profile";
import type { CharacterBudgetInput } from "@/modules/character-build/domain/types";
import { countModifierApplications } from "./modifier-applications";
import { hasLinkedOffensiveModifier } from "./linked-offensive-profile";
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

export function readAttackProfileSelection(power: Power, effectId: string) {
  const effects = hasLinkedOffensiveModifier(power)
    ? power.effects
    : [{ id: effectId }];
  const values = new Set(
    effects
      .map(({ id }) => power.effectOptions?.[id]?.attackProfileSkillId)
      .filter((id) => id !== undefined),
  );
  return {
    declared: values.size > 0,
    conflict: values.size > 1,
    skillId: values.values().next().value,
  };
}

/** Null means a deliberate base-only declaration. Undefined is missing or invalid. */
export function getSheetAttackSpecialty(
  sheet: Pick<AttackSheet, "skills">,
  power: Power,
  effectId: string,
  range: RangeType,
): { id: string; label: string; value: number } | null | undefined {
  if (range !== "perto" && range !== "distancia") return;
  const { conflict, skillId: selected } = readAttackProfileSelection(
    power,
    effectId,
  );
  if (conflict) return;
  if (selected === null) return null;
  if (typeof selected !== "string" || !selected.trim()) return;
  const matches = getAttackProfileSkills(sheet.skills, range).filter(
    ({ id }) => id === selected,
  );
  if (matches.length !== 1) return;
  const { value = 0, others = 0, specialization } = matches[0];
  if (
    !Number.isSafeInteger(value) ||
    value < 0 ||
    !Number.isSafeInteger(others) ||
    !Number.isSafeInteger(value + others) ||
    !specialization
  )
    return;
  return { id: selected, label: specialization, value: value + others };
}

/** A declared sheet profile, not a situational attack roll. No link is guessed. */
export function getSheetAttackProfileBonus(
  sheet: AttackSheet,
  power: Power,
  effectId: string,
  range: RangeType,
): number | undefined {
  const specialty = getSheetAttackSpecialty(sheet, power, effectId, range);
  if (specialty === undefined) return;
  const attribute = range === "perto" ? "LUT" : "DES";
  const base = sheet.attributes.find(({ id }) => id === attribute)?.value;
  if (base === undefined || !Number.isSafeInteger(base)) return;
  const skillBonus = specialty?.value ?? 0;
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
