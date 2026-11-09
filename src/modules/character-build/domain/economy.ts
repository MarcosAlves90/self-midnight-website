import { calculatePowerTotalCost } from "@/modules/powers";
import {
  getAdvantageDefinition,
  validateAdvantageDefinition,
} from "@/modules/advantages";
import type { CharacterBudgetInput, PowerPointBreakdown } from "./types";

export type { CharacterBudgetInput, PowerPointBreakdown } from "./types";

export function calculatePowerPointBreakdown(
  input: CharacterBudgetInput,
): PowerPointBreakdown {
  const initial =
    input.powerLevel * 15 + input.extraPoints + (input.awardedPowerPoints ?? 0);
  const attributes = input.attributes.reduce(
    (total, attribute) => total + attribute.value * 2,
    0,
  );
  const defenses = Object.values(input.defenses).reduce(
    (total, value) => total + value,
    0,
  );
  const skills = Math.ceil(
    input.skills
      .filter((skill) => !skill.isTemplate)
      .reduce((total, skill) => total + Math.max(0, skill.value ?? 0), 0) / 2,
  );
  const advantages = input.advantages.reduce((total, advantage) => {
    const definition = getAdvantageDefinition(advantage.advantageId);
    if (!definition || !validateAdvantageDefinition(definition).valid) {
      return total;
    }
    if (!Number.isInteger(advantage.ranks) || advantage.ranks < 1) {
      return total;
    }
    return total + advantage.ranks * definition.costPerRank;
  }, 0);
  const powers = input.powers.reduce(
    (total, power) => total + calculatePowerTotalCost(power),
    0,
  );
  const spentByCategory = {
    attributes,
    defenses,
    skills,
    advantages,
    powers,
  };
  const totalSpent = Object.values(spentByCategory).reduce(
    (total, cost) => total + cost,
    0,
  );

  return {
    initial,
    spentByCategory,
    totalSpent,
    remaining: initial - totalSpent,
  };
}
