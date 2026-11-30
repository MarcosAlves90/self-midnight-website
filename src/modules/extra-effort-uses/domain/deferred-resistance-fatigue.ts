export interface DeferredResistanceFatigue {
  /** Server-derived provenance of the condition, not the player's label. */
  source: string;
  /** The standard next own turn has already begun. */
  due: boolean;
}

type ConditionSource = { source?: string; conditionId: string };

const controlConditions = new Set([
  "compelled", "compulsao", "controlled", "controlado", "controlada",
]);

export function isControlCondition(conditionId: string): boolean {
  return controlConditions.has(conditionId
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase());
}

export function doesControlSourceRemain(
  conditions: readonly ConditionSource[],
  source: string,
): boolean {
  return conditions.some((condition) => condition.source === source &&
    isControlCondition(condition.conditionId));
}

/** Release only fatigue that has actually come due and whose effect has ended. */
export function releaseDeferredResistanceFatigue(
  ledger: readonly DeferredResistanceFatigue[],
  conditions: readonly ConditionSource[],
) {
  const remaining = ledger.filter((entry) => !entry.due ||
    doesControlSourceRemain(conditions, entry.source));
  return { remaining, applied: ledger.length - remaining.length };
}

/** A Hero Point covers one new obligation at the start of the next own turn. */
export function startDeferredResistanceFatigue(
  ledger: readonly DeferredResistanceFatigue[],
  conditions: readonly ConditionSource[],
  recoverOne: boolean,
) {
  const coverIndex = recoverOne ? ledger.findIndex((entry) => !entry.due) : -1;
  const result = releaseDeferredResistanceFatigue(
    ledger.filter((_, index) => index !== coverIndex).map((entry) =>
      entry.due ? entry : { ...entry, due: true }),
    conditions,
  );
  return { ...result, recovered: coverIndex === -1 ? 0 : 1 };
}
