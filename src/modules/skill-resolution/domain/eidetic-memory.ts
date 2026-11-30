import { hasPositiveAdvantage, type AdvantageInstance } from "../../advantages";
import type { CheckModifier } from "../../check-resolution";
import type { Skill } from "@/lib/types/character";

export type EideticSkillUse = "recall" | "answer-from-knowledge";

/** The table confirms if the task concerns prior experience or answering a knowledge question. */
export function resolveEideticSkillUse(
  use: EideticSkillUse | undefined,
  skill: Skill,
  advantages: readonly AdvantageInstance[],
): { untrainedExpertise: boolean; modifiers: CheckModifier[] } {
  if (use === undefined) return { untrainedExpertise: false, modifiers: [] };
  if (use !== "recall" && use !== "answer-from-knowledge")
    throw new Error("Uso de Memória Eidética inválido.");
  if (!hasPositiveAdvantage(advantages, "memoria_eidetica"))
    throw new Error("Este teste exige a vantagem Memória Eidética.");
  const expertise = (skill.id === "ESPECIALIDADE" || skill.parentId === "ESPECIALIDADE")
    && typeof skill.specialization === "string" && skill.specialization.trim() !== "";
  if (use === "answer-from-knowledge" && !expertise)
    throw new Error("Responder sem treinamento exige uma especialização apropriada.");
  return {
    untrainedExpertise: expertise,
    modifiers: use === "recall" ? [{ label: "Memória Eidética", value: 5 }] : [],
  };
}
