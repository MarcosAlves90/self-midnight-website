import type { AdvantageInstance } from "./types";

export const POWER_ATTACK_ADVANTAGE_ID = "ataque_poderoso" as const;

const BASIC_POWER_ATTACK_MAX_PENALTY = 2;
const ADVANTAGE_POWER_ATTACK_MAX_PENALTY = 5;

export interface PowerAttackTradeoffInput {
  attackBonus: number;
  effectRank: number;
  hasPowerAttack: boolean;
  selectedPenalty: number;
}

export interface PowerAttackTradeoff {
  maximumPenalty: number;
  attackPenalty: number;
  effectRank: number;
}

function assertInteger(
  value: unknown,
  message: string,
): asserts value is number {
  if (!Number.isFinite(value) || !Number.isInteger(value)) {
    throw new Error(message);
  }
}

export function hasPowerAttackAdvantage(
  advantages: readonly AdvantageInstance[] | undefined,
): boolean {
  if (advantages === undefined) return false;
  if (!Array.isArray(advantages)) {
    throw new Error("Power Attack advantages must be a list");
  }

  const matches = advantages.filter(
    (advantage) => advantage.advantageId === POWER_ATTACK_ADVANTAGE_ID,
  );
  if (matches.length > 1) {
    throw new Error("Power Attack advantage cannot be duplicated");
  }
  const advantage = matches[0];
  if (advantage === undefined) return false;
  assertInteger(
    advantage.ranks,
    "Power Attack advantage ranks must be an integer",
  );
  if (advantage.ranks < 0 || advantage.ranks > 1) {
    throw new Error("Power Attack advantage ranks must be zero or one");
  }
  return advantage.ranks === 1;
}

export function resolvePowerAttackTradeoff(
  input: PowerAttackTradeoffInput,
): PowerAttackTradeoff {
  if (typeof input !== "object" || input === null) {
    throw new Error("Power Attack tradeoff input must be an object");
  }
  assertInteger(
    input.attackBonus,
    "Power Attack attack bonus must be an integer",
  );
  assertInteger(
    input.effectRank,
    "Power Attack effect rank must be an integer",
  );
  assertInteger(
    input.selectedPenalty,
    "Power Attack tradeoff must be a non-negative integer",
  );
  if (
    typeof input.hasPowerAttack !== "boolean" ||
    input.effectRank < 0 ||
    input.selectedPenalty < 0
  ) {
    throw new Error("Power Attack tradeoff input is invalid");
  }

  const maneuverMaximum = input.hasPowerAttack
    ? ADVANTAGE_POWER_ATTACK_MAX_PENALTY
    : BASIC_POWER_ATTACK_MAX_PENALTY;
  const maximumPenalty = Math.max(
    0,
    Math.min(maneuverMaximum, input.effectRank, input.attackBonus),
  );
  if (input.selectedPenalty > maximumPenalty) {
    throw new Error("Power Attack tradeoff exceeds the available limit");
  }

  return {
    maximumPenalty,
    attackPenalty: input.selectedPenalty,
    effectRank: input.effectRank + input.selectedPenalty,
  };
}
