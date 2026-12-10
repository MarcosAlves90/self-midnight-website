import {
  checkedFinalSum,
  PrecisionOverflowError,
} from "@/lib/checked-arithmetic";

type SkillAmounts = {
  isTemplate?: boolean;
  value?: number;
  others?: number;
};

function sumOrUnavailable(values: readonly number[]) {
  try {
    return checkedFinalSum(values);
  } catch (error) {
    if (error instanceof PrecisionOverflowError) return null;
    throw error;
  }
}

export function getSkillColumnTotals(skills: readonly SkillAmounts[]) {
  const ranks: number[] = [];
  const others: number[] = [];
  for (const skill of skills) {
    if (skill.isTemplate) continue;
    ranks.push(skill.value ?? 0);
    others.push(skill.others ?? 0);
  }

  return {
    count: ranks.length,
    ranks: sumOrUnavailable(ranks),
    others: sumOrUnavailable(others),
    combined: sumOrUnavailable(ranks.concat(others)),
  };
}
