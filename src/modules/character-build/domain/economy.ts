import { CHARACTER_DEFENSE_IDS } from "@/modules/character-defense/domain/types";
import { getConstructAbilitySemantics } from "@/modules/constructs/domain/construct-ability-semantics";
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

  // Restored abilities are purchased from -5, not the ordinary baseline 0.
  const profile = input.constructProfile;
  const semantics = profile && getConstructAbilitySemantics(profile);
  const absent = new Set<string>(semantics?.absentAbilityIds);
  const restored = new Set<string>(semantics ? profile?.restoredAbilities : []);
  let attributes = 0;
  for (const attribute of input.attributes) {
    // The base Construct package is net-zero; placeholder values are not purchased traits.
    if (absent.has(attribute.id)) continue;
    const paidRanks = restored.has(attribute.id) ? checkedAdd(attribute.value, 5) : attribute.value;
    attributes = checkedAdd(attributes, checkedMultiply(paidRanks, 2));
  }

  // defenses: sum with checked ops
  let defenses = 0;
  for (const id of CHARACTER_DEFENSE_IDS) {
    defenses = checkedAdd(defenses, input.defenses[id]);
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
