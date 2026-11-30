import type { AdvantageInstance } from "./types";

const advantageByManeuver = {
  accurate: "ataque_acurado",
  "all-out": "ataque_tudo_ou_nada",
  defensive: "ataque_defensivo",
} as const;

export type AttackTradeoffManeuver = keyof typeof advantageByManeuver;
export type AttackTradeoffChoice = Readonly<{
  maneuver: AttackTradeoffManeuver;
  amount: number;
}>;
type TradeoffInputs = {
  attackBonus: number;
  effectRank: number;
  dodge: number;
  parry: number;
  advantages?: readonly AdvantageInstance[];
};

export function parseAttackTradeoffChoice(
  value: unknown,
): AttackTradeoffChoice {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("Escolha de manobra inválida.");
  const { maneuver, amount } = value as Record<string, unknown>;
  if (
    Object.keys(value).length !== 2 ||
    (maneuver !== "accurate" &&
      maneuver !== "all-out" &&
      maneuver !== "defensive") ||
    typeof amount !== "number" ||
    !Number.isSafeInteger(amount) ||
    amount < 1 ||
    amount > 5
  )
    throw new Error("Escolha ou valor de manobra inválido.");
  return { maneuver, amount };
}

function hasManeuverAdvantage(
  maneuver: AttackTradeoffManeuver,
  advantages?: readonly AdvantageInstance[],
): boolean {
  const matches = (advantages ?? []).filter(
    ({ advantageId }) => advantageId === advantageByManeuver[maneuver],
  );
  if (
    matches.length > 1 ||
    matches.some(({ ranks }) => ranks !== 0 && ranks !== 1)
  )
    throw new Error(
      "A vantagem de combate deve ser uma escolha única e não graduada.",
    );
  return matches[0]?.ranks === 1;
}

export type AttackTradeoffCaps = Readonly<
  Record<AttackTradeoffManeuver, 2 | 5>
>;
export function getAttackTradeoffCaps(
  advantages?: readonly AdvantageInstance[],
): AttackTradeoffCaps {
  return {
    accurate: hasManeuverAdvantage("accurate", advantages) ? 5 : 2,
    "all-out": hasManeuverAdvantage("all-out", advantages) ? 5 : 2,
    defensive: hasManeuverAdvantage("defensive", advantages) ? 5 : 2,
  };
}

/** Handbook Deluxe, pp. 131, 134–135, 249. Exchange equal values; protect floors and doubling. */
export function maxAttackTradeoff(
  maneuver: AttackTradeoffManeuver,
  input: TradeoffInputs,
): number {
  const { attackBonus, effectRank, dodge, parry } = input;
  if (![attackBonus, effectRank, dodge, parry].every(Number.isSafeInteger))
    throw new Error(
      "Bônus de ataque, efeito e defesas precisam de valores inteiros válidos.",
    );
  const limit = hasManeuverAdvantage(maneuver, input.advantages) ? 5 : 2;
  const exchanged =
    maneuver === "accurate" ? effectRank : Math.min(dodge, parry);
  return Math.max(0, Math.min(limit, attackBonus, exchanged));
}

export function resolveAttackTradeoff(
  value: AttackTradeoffChoice,
  input: TradeoffInputs,
) {
  const { maneuver, amount } = parseAttackTradeoffChoice(value);
  if (amount > maxAttackTradeoff(maneuver, input))
    throw new Error(
      "A troca ultrapassa o limite disponível para esta manobra.",
    );
  return {
    attackAdjustment: maneuver === "defensive" ? -amount : amount,
    effectRank: input.effectRank - (maneuver === "accurate" ? amount : 0),
    activeDefenseAdjustment:
      maneuver === "all-out" ? -amount : maneuver === "defensive" ? amount : 0,
  };
}

export interface AttackTradeoffSubmission {
  attackTradeoff?: AttackTradeoffChoice;
  attackTradeoffVersion?: number;
}

export function readAttackTradeoffSubmission(input: {
  attackTradeoff?: unknown;
  attackTradeoffVersion?: unknown;
}): AttackTradeoffSubmission {
  if (
    input.attackTradeoff === undefined &&
    input.attackTradeoffVersion === undefined
  )
    return {};
  const attackTradeoff = parseAttackTradeoffChoice(input.attackTradeoff);
  const version = input.attackTradeoffVersion;
  if (
    typeof version !== "number" ||
    !Number.isSafeInteger(version) ||
    version < 1
  )
    throw new Error(
      "A manobra precisa corresponder à versão exibida do encontro.",
    );
  return { attackTradeoff, attackTradeoffVersion: version };
}
