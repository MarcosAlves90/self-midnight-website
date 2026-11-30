export const INCAPACITATING_CONDITION_IDS = [
  "incapacitado",
  "incapacitated",
  "moribundo",
  "dying",
] as const;

export function isTerminalCondition(conditionId: unknown): boolean {
  return conditionId === "morto" || conditionId === "dead";
}

export const SURPRISED_CONDITION_IDS = ["surpreso", "surprised"] as const;

export const DAZED_CONDITION_IDS = [
  "tonto",
  "dazed",
  "abatido",
  "staggered",
] as const;

export const STUNNED_CONDITION_IDS = ["atordoado", "stunned"] as const;

export function isEntrancedCondition(conditionId: unknown): boolean {
  return conditionId === "transe" || conditionId === "entranced";
}

export const DEFENSELESS_CONDITION_IDS = ["indefeso", "defenseless"] as const;

export const BLIND_CONDITION_IDS = ["blind", "cego"] as const;
export const DEAF_CONDITION_IDS = ["deaf", "surdo"] as const;

export const VULNERABLE_CONDITION_IDS = ["vulneravel", "vulnerable", ...BLIND_CONDITION_IDS] as const;

export const DISABLED_CONDITION_IDS = ["disabled", "desabilitado"] as const;

export const ATTACK_DISABLED_CONDITION_IDS = ["attack-disabled"] as const;

export const FIGHTING_DISABLED_CONDITION_IDS = ["fighting-disabled"] as const;

export const PERCEPTION_DISABLED_CONDITION_IDS = [
  "perception-disabled",
] as const;

export const FATIGUED_CONDITION_IDS = ["fatigado", "fatigued"] as const;

export const EXHAUSTED_CONDITION_IDS = ["exausto", "exhausted"] as const;

export const BOUND_CONDITION_IDS = ["bound"] as const;

export const PARALYZED_CONDITION_IDS = ["paralisado", "paralyzed"] as const;

export const PRONE_CONDITION_IDS = ["caido", "prone"] as const;

export const UNAWARE_CONDITION_IDS = ["unaware", "desatento"] as const;

export const RESTRAINED_CONDITION_IDS = ["restrained"] as const;

export const IMPAIRED_CONDITION_IDS = [
  "impaired",
  "prejudicado",
  ...EXHAUSTED_CONDITION_IDS,
  ...BOUND_CONDITION_IDS,
] as const;

export const ATTACK_IMPAIRED_CONDITION_IDS = ["attack-impaired"] as const;

export const FIGHTING_IMPAIRED_CONDITION_IDS = ["fighting-impaired"] as const;

export const PERCEPTION_IMPAIRED_CONDITION_IDS = [
  "perception-impaired",
] as const;

export const HINDERED_CONDITION_IDS = [
  ...BLIND_CONDITION_IDS,
  "impedido",
  "hindered",
  ...FATIGUED_CONDITION_IDS,
  ...EXHAUSTED_CONDITION_IDS,
  ...PRONE_CONDITION_IDS,
  ...RESTRAINED_CONDITION_IDS,
  "abatido",
  "staggered",
] as const;

export const IMMOBILE_CONDITION_IDS = [
  "imovel",
  "immobile",
  ...PARALYZED_CONDITION_IDS,
  ...BOUND_CONDITION_IDS,
] as const;

export function isIncapacitatingCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    INCAPACITATING_CONDITION_IDS.includes(
      conditionId as (typeof INCAPACITATING_CONDITION_IDS)[number],
    )
  );
}

export function isSurprisedCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    SURPRISED_CONDITION_IDS.includes(
      conditionId as (typeof SURPRISED_CONDITION_IDS)[number],
    )
  );
}

export function isDazedCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    DAZED_CONDITION_IDS.includes(
      conditionId as (typeof DAZED_CONDITION_IDS)[number],
    )
  );
}

export function isStunnedCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    STUNNED_CONDITION_IDS.includes(
      conditionId as (typeof STUNNED_CONDITION_IDS)[number],
    )
  );
}

export function isDefenselessCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    DEFENSELESS_CONDITION_IDS.includes(
      conditionId as (typeof DEFENSELESS_CONDITION_IDS)[number],
    )
  );
}

export function isVulnerableCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    VULNERABLE_CONDITION_IDS.includes(
      conditionId as (typeof VULNERABLE_CONDITION_IDS)[number],
    )
  );
}

export function isDisabledCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    DISABLED_CONDITION_IDS.includes(
      conditionId as (typeof DISABLED_CONDITION_IDS)[number],
    )
  );
}

export function isAttackDisabledCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    ATTACK_DISABLED_CONDITION_IDS.includes(
      conditionId as (typeof ATTACK_DISABLED_CONDITION_IDS)[number],
    )
  );
}

export function isFightingDisabledCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    FIGHTING_DISABLED_CONDITION_IDS.includes(
      conditionId as (typeof FIGHTING_DISABLED_CONDITION_IDS)[number],
    )
  );
}

export function isPerceptionDisabledCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    PERCEPTION_DISABLED_CONDITION_IDS.includes(
      conditionId as (typeof PERCEPTION_DISABLED_CONDITION_IDS)[number],
    )
  );
}

export function isFatiguedCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    FATIGUED_CONDITION_IDS.includes(
      conditionId as (typeof FATIGUED_CONDITION_IDS)[number],
    )
  );
}

export function isExhaustedCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    EXHAUSTED_CONDITION_IDS.includes(
      conditionId as (typeof EXHAUSTED_CONDITION_IDS)[number],
    )
  );
}

export function isBoundCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    BOUND_CONDITION_IDS.includes(
      conditionId as (typeof BOUND_CONDITION_IDS)[number],
    )
  );
}

export function isParalyzedCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    PARALYZED_CONDITION_IDS.includes(
      conditionId as (typeof PARALYZED_CONDITION_IDS)[number],
    )
  );
}

export function isImpairedCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    IMPAIRED_CONDITION_IDS.includes(
      conditionId as (typeof IMPAIRED_CONDITION_IDS)[number],
    )
  );
}

export function isAttackImpairedCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    ATTACK_IMPAIRED_CONDITION_IDS.includes(
      conditionId as (typeof ATTACK_IMPAIRED_CONDITION_IDS)[number],
    )
  );
}

export function isFightingImpairedCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    FIGHTING_IMPAIRED_CONDITION_IDS.includes(
      conditionId as (typeof FIGHTING_IMPAIRED_CONDITION_IDS)[number],
    )
  );
}

export function isPerceptionImpairedCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    PERCEPTION_IMPAIRED_CONDITION_IDS.includes(
      conditionId as (typeof PERCEPTION_IMPAIRED_CONDITION_IDS)[number],
    )
  );
}

export function isProneCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    PRONE_CONDITION_IDS.includes(
      conditionId as (typeof PRONE_CONDITION_IDS)[number],
    )
  );
}

export function isUnawareCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    UNAWARE_CONDITION_IDS.includes(
      conditionId as (typeof UNAWARE_CONDITION_IDS)[number],
    )
  );
}

export function isRestrainedCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    RESTRAINED_CONDITION_IDS.includes(
      conditionId as (typeof RESTRAINED_CONDITION_IDS)[number],
    )
  );
}

export function isHinderedCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    HINDERED_CONDITION_IDS.includes(
      conditionId as (typeof HINDERED_CONDITION_IDS)[number],
    )
  );
}

export function isImmobileCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    IMMOBILE_CONDITION_IDS.includes(
      conditionId as (typeof IMMOBILE_CONDITION_IDS)[number],
    )
  );
}
