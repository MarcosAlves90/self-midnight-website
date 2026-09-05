import type {
  CheckKind,
  CheckModifier,
} from "../../check-resolution/domain/types";
import {
  isAttackDisabledCondition,
  isAttackImpairedCondition,
  isDisabledCondition,
  isImpairedCondition,
} from "./condition-implications";
import type { ConditionInstance } from "./types";

function isDisabledForCheck(conditionId: string, kind: CheckKind): boolean {
  return (
    isDisabledCondition(conditionId) ||
    (kind === "ataque" && isAttackDisabledCondition(conditionId))
  );
}

function isImpairedForCheck(conditionId: string, kind: CheckKind): boolean {
  return (
    isImpairedCondition(conditionId) ||
    (kind === "ataque" && isAttackImpairedCondition(conditionId))
  );
}

export function collectSessionConditionModifiers(
  conditions: readonly ConditionInstance[],
  kind: CheckKind,
): readonly CheckModifier[] {
  const hasDisabled = conditions.some((condition) =>
    isDisabledForCheck(condition.conditionId, kind),
  );

  return conditions
    .filter(
      (condition) =>
        isDisabledForCheck(condition.conditionId, kind) ||
        (!hasDisabled && isImpairedForCheck(condition.conditionId, kind)),
    )
    .map(({ label, conditionId }) => ({
      label,
      value: isDisabledForCheck(conditionId, kind) ? -5 : -2,
    }));
}
