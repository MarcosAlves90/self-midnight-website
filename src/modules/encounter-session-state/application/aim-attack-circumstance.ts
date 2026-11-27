import type { EncounterState } from "@/modules/encounter-state";
import type { CharacterDocument } from "@/lib/types/character";
import { isValidEncounterPosition } from "@/modules/encounter-state/domain/area-geometry";

const ADJACENT_FEET = 5;

type AimAttackCircumstance = {
  label: "Mirar" | "Mira Aprimorada";
  value: 2 | 5 | 10;
};

/**
 * Handbook pp. 136 and 246. This determines the bonus only, not eligibility
 * to attack, start/maintain Aim, or consume the retained action.
 */
export function resolveAimAttackCircumstance({
  attackRange,
  actorPosition,
  targetPosition,
  improved,
}: {
  attackRange: "close" | "ranged" | "area" | "perception";
  actorPosition: unknown;
  targetPosition: unknown;
  improved: boolean;
}): AimAttackCircumstance | undefined {
  if (attackRange !== "close" && attackRange !== "ranged") return undefined;

  let near = attackRange === "close";
  if (!near) {
    if (
      !isValidEncounterPosition(actorPosition) ||
      !isValidEncounterPosition(targetPosition)
    )
      return undefined;

    const dx = actorPosition.x - targetPosition.x;
    const dy = actorPosition.y - targetPosition.y;
    near = dx * dx + dy * dy <= ADJACENT_FEET * ADJACENT_FEET;
  }

  return improved
    ? { label: "Mira Aprimorada", value: near ? 10 : 5 }
    : { label: "Mirar", value: near ? 5 : 2 };
}

export function resolveMaintainedAimBonus(
  encounter: EncounterState,
  actorId: string,
  targetId: string,
  range: "close" | "ranged",
  advantages: CharacterDocument["advantages"] | undefined,
): AimAttackCircumstance | undefined {
  const actor = encounter.participants[actorId];
  const target = encounter.participants[targetId];
  if (
    !encounter.started ||
    encounter.activeParticipantId !== actorId ||
    actor?.aimManeuver?.maintainedRound !== encounter.round ||
    !target
  )
    return undefined;
  return resolveAimAttackCircumstance({
    attackRange: range,
    actorPosition: actor.position,
    targetPosition: target.position,
    improved:
      advantages?.some(
        (advantage) =>
          advantage.advantageId === "mira_aprimorada" && advantage.ranks === 1,
      ) ?? false,
  });
}

export function resolveSplitAimBonus(
  encounter: EncounterState,
  actorId: string,
  targetIds: readonly string[],
  range: "close" | "ranged",
  advantages: CharacterDocument["advantages"] | undefined,
): AimAttackCircumstance | undefined {
  let smallest: AimAttackCircumstance | undefined;
  // Split uses one shared attack roll. The adjacent value cannot be used as
  // the common bonus if another target qualifies only for the distant value.
  for (const targetId of targetIds) {
    const next = resolveMaintainedAimBonus(
      encounter,
      actorId,
      targetId,
      range,
      advantages,
    );
    if (!next) return undefined;
    if (!smallest || next.value < smallest.value) smallest = next;
  }
  return smallest;
}
