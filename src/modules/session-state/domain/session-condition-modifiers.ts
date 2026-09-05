import type {
  CheckKind,
  CheckModifier,
  CheckTrait,
} from "../../check-resolution/domain/types";
import { isCheckTrait } from "../../check-resolution/domain/types";
import {
  isAttackDisabledCondition,
  isAttackImpairedCondition,
  isDisabledCondition,
  isFightingDisabledCondition,
  isFightingImpairedCondition,
  isImpairedCondition,
  isPerceptionDisabledCondition,
  isPerceptionImpairedCondition,
} from "./condition-implications";
import type { ConditionInstance } from "./types";

function isDisabledForCheck(
  conditionId: string,
  kind: CheckKind,
  checkTrait: CheckTrait | undefined,
): boolean {
  return (
    isDisabledCondition(conditionId) ||
    (kind === "ataque" && isAttackDisabledCondition(conditionId)) ||
    (checkTrait === "fighting" && isFightingDisabledCondition(conditionId)) ||
    (checkTrait === "perception" && isPerceptionDisabledCondition(conditionId))
  );
}

function isImpairedForCheck(
  conditionId: string,
  kind: CheckKind,
  checkTrait: CheckTrait | undefined,
): boolean {
  return (
    isImpairedCondition(conditionId) ||
    (kind === "ataque" && isAttackImpairedCondition(conditionId)) ||
    (checkTrait === "fighting" && isFightingImpairedCondition(conditionId)) ||
    (checkTrait === "perception" && isPerceptionImpairedCondition(conditionId))
  );
}

export function collectSessionConditionModifiers(
  conditions: readonly ConditionInstance[],
  kind: CheckKind,
  checkTrait?: CheckTrait,
): readonly CheckModifier[] {
  if (checkTrait !== undefined && !isCheckTrait(checkTrait)) {
    throw new Error("session check trait is invalid");
  }

  const hasDisabled = conditions.some((condition) =>
    isDisabledForCheck(condition.conditionId, kind, checkTrait),
  );

  return conditions
    .filter(
      (condition) =>
        isDisabledForCheck(condition.conditionId, kind, checkTrait) ||
        (!hasDisabled &&
          isImpairedForCheck(condition.conditionId, kind, checkTrait)),
    )
    .map(({ label, conditionId }) => ({
      label,
      value: isDisabledForCheck(conditionId, kind, checkTrait) ? -5 : -2,
    }));
}
