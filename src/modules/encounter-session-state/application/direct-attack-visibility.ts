import {
  getPreciseAttackFocuses,
  type RolledAttackRange,
} from "../../advantages/domain/combat-advantage-profile";
import type { AdvantageInstance } from "../../advantages";
import type { CheckModifier } from "../../check-resolution";
import { isLineOfEffectBlocked, type EncounterState } from "../../encounter-state";
import type { EncounterPosition } from "../../encounter-state/domain/types";

function samePosition(first: EncounterPosition | undefined, second: EncounterPosition): boolean {
  return Boolean(first && first.x === second.x && first.y === second.y);
}

/** Precise Attack (p. 139) only removes the chosen attack-check penalty.
 *  Cover and Concealment (pp. 244–245) can still prevent choosing a target.
 */
export function getDirectAttackVisibilityModifiers(
  state: EncounterState,
  attackerId: string,
  targetId: string,
  range: RolledAttackRange,
  advantages: readonly AdvantageInstance[] | undefined,
): CheckModifier[] {
  const attacker = state.participants[attackerId]?.position;
  const target = state.participants[targetId]?.position;
  if (attacker && target && isLineOfEffectBlocked(attacker, target, state.lineOfEffectBlockers)) {
    throw new Error("O ataque não tem linha de efeito até o alvo.");
  }
  const judgment = state.directAttackVisibility?.find((row) =>
    row.attackerId === attackerId && row.targetId === targetId &&
    samePosition(attacker, row.attackerPosition) && samePosition(target, row.targetPosition));
  if (!judgment) return [];
  if (judgment.cover === "complete" || judgment.concealment === "unknown-location")
    throw new Error("Este alvo não está disponível para o ataque.");

  const ignores = getPreciseAttackFocuses(advantages);
  const modifiers: CheckModifier[] = [];
  if (judgment.cover !== "none" && !ignores.has(`${range}-cover`))
    modifiers.push({ label: "Cobertura", value: judgment.cover === "partial" ? -2 : -5 });
  if (judgment.concealment !== "none" && !ignores.has(`${range}-concealment`))
    modifiers.push({ label: "Ocultação", value: judgment.concealment === "partial" ? -2 : -5 });
  return modifiers;
}
