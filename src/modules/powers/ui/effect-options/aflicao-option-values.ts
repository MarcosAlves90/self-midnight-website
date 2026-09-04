export interface AfflictionConditionChoice {
  id: string;
  label: string;
}

export interface AfflictionDegreeOption {
  extraKey: string;
  options: readonly AfflictionConditionChoice[];
}

export function normalizeAfflictionExtraConditions(
  values: Record<string, unknown>,
  degree: AfflictionDegreeOption,
  count: number,
): string[] {
  const selected: unknown[] = Array.isArray(values[degree.extraKey])
    ? (values[degree.extraKey] as unknown[])
    : [];
  const fallback = degree.options[0]?.id;

  return Array.from({ length: count }, (_, index) => {
    const value = selected[index];
    return typeof value === "string" &&
      degree.options.some((choice) => choice.id === value)
      ? value
      : fallback;
  }).filter((value): value is string => value !== undefined);
}

export function updateAfflictionExtraCondition(
  values: Record<string, unknown>,
  extraKey: string,
  index: number,
  value: string,
): Record<string, unknown> {
  const selected = Array.isArray(values[extraKey])
    ? values[extraKey].filter(
        (item): item is string => typeof item === "string",
      )
    : [];
  const next = [...selected];
  next[index] = value;
  return { ...values, [extraKey]: next };
}
