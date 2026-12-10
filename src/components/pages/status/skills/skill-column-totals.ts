type SkillAmounts = {
  isTemplate?: boolean;
  value?: number;
  others?: number;
};

const safeLimit = BigInt(Number.MAX_SAFE_INTEGER);

function toSafeNumber(value: bigint | null) {
  return value !== null && value >= -safeLimit && value <= safeLimit
    ? Number(value)
    : null;
}

function addSkillAmount(total: bigint | null, value = 0) {
  return total !== null && Number.isSafeInteger(value)
    ? total + BigInt(value)
    : null;
}

export function getSkillColumnTotals(skills: readonly SkillAmounts[]) {
  let count = 0;
  let ranks: bigint | null = BigInt(0);
  let others: bigint | null = BigInt(0);
  for (const skill of skills) {
    if (skill.isTemplate) continue;
    count++;
    ranks = addSkillAmount(ranks, skill.value);
    others = addSkillAmount(others, skill.others);
  }
  const combined = ranks === null || others === null ? null : ranks + others;
  return {
    count,
    ranks: toSafeNumber(ranks),
    others: toSafeNumber(others),
    combined: toSafeNumber(combined),
  };
}
