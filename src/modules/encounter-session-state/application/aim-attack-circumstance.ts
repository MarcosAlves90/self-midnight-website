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
