import { calculatePowerTotalCost } from "@/modules/powers";
import type { CharacterBudgetInput, PowerPointBreakdown } from "./types";

export type { CharacterBudgetInput, PowerPointBreakdown } from "./types";

export function calculatePowerPointBreakdown(
  input: CharacterBudgetInput,
): PowerPointBreakdown {
  const initial = input.powerLevel * 15 + input.extraPoints;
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
      .reduce((total, skill) => total + (skill.value ?? 0), 0) / 2,
  );
  const advantages = input.advantages.reduce(
    (total, advantage) => total + advantage.ranks,
    0,
  );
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
