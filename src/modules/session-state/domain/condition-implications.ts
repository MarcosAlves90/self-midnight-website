export const INCAPACITATING_CONDITION_IDS = [
  "incapacitado",
  "incapacitated",
  "moribundo",
  "dying",
] as const;

export const HINDERED_CONDITION_IDS = [
  "impedido",
  "hindered",
  "fatigado",
  "fatigued",
  "exausto",
  "exhausted",
  "caido",
  "prone",
  "abatido",
  "staggered",
] as const;

export const IMMOBILE_CONDITION_IDS = [
  "imovel",
  "immobile",
  "paralisado",
  "paralyzed",
] as const;

export function isIncapacitatingCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    INCAPACITATING_CONDITION_IDS.includes(
      conditionId as (typeof INCAPACITATING_CONDITION_IDS)[number],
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
