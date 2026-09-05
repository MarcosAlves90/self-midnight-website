export const INCAPACITATING_CONDITION_IDS = [
  "incapacitado",
  "incapacitated",
  "moribundo",
  "dying",
] as const;

export function isIncapacitatingCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    INCAPACITATING_CONDITION_IDS.includes(
      conditionId as (typeof INCAPACITATING_CONDITION_IDS)[number],
    )
  );
}
