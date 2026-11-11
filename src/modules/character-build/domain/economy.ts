import { calculatePowerTotalCost } from "@/modules/powers";
import {
  getAdvantageDefinition,
  validateAdvantageDefinition,
} from "@/modules/advantages";
import type { CharacterBudgetInput, PowerPointBreakdown } from "./types";
import {
  checkedAdd,
  checkedSubtract,
  checkedMultiply,
  checkedSum,
  PrecisionOverflowError,
} from "@/lib/checked-arithmetic";

export type { CharacterBudgetInput, PowerPointBreakdown } from "./types";

export function calculatePowerPointBreakdown(
  input: CharacterBudgetInput,
): PowerPointBreakdown {
  // initial: PL * 15 + extraPoints + awardedPowerPoints (checked)
  const initial = checkedAdd(
    checkedAdd(checkedMultiply(input.powerLevel, 15), input.extraPoints),
    input.awardedPowerPoints ?? 0,
  );

  // attributes: sum of (value * 2) with checked ops
  let attributes = 0;
  for (const attribute of input.attributes) {
    attributes = checkedAdd(attributes, checkedMultiply(attribute.value, 2));
  }

  // defenses: sum with checked ops
  let defenses = 0;
  for (const value of Object.values(input.defenses)) {
    defenses = checkedAdd(defenses, value);
  }

  // skills: sum positive originals with checkedSum (preserves decimal precision), then ceil( * 0.5 ) via checkedMultiply to avoid underflow
  const skillValues = input.skills
    .filter((s) => !s.isTemplate)
    .map((s) => Math.max(0, s.value ?? 0));
  const skillsRaw = checkedSum(skillValues);
  const skills = Math.ceil(checkedMultiply(skillsRaw, 0.5));

  // advantages: ranks * costPerRank with checked ops
  let advantages = 0;
  for (const advantage of input.advantages) {
    if (!Number.isInteger(advantage.ranks) || advantage.ranks < 1) {
      continue;
    }
    const definition = getAdvantageDefinition(advantage.advantageId);
    if (!definition || !validateAdvantageDefinition(definition).valid) {
      continue;
    }
    advantages = checkedAdd(
      advantages,
      checkedMultiply(advantage.ranks, definition.costPerRank),
    );
  }

  // powers: sum with checked ops
  let powers = 0;
  for (const power of input.powers) {
    powers = checkedAdd(powers, calculatePowerTotalCost(power));
  }

  const spentByCategory = {
    attributes,
    defenses,
    skills,
    advantages,
    powers,
  };

  // totalSpent: sum all categories with checked ops
  let totalSpent = 0;
  for (const cost of Object.values(spentByCategory)) {
    totalSpent = checkedAdd(totalSpent, cost);
  }

  // remaining: initial - totalSpent (checked)
  const remaining = checkedSubtract(initial, totalSpent);

  return {
    initial,
    spentByCategory,
    totalSpent,
    remaining,
  };
}
