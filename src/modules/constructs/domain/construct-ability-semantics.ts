import type { AbilityId } from "@/modules/session-state";
import {
  getConstructProfileViolations,
  type ConstructProfileValidationViolation,
} from "./construct-profile";
import type { CharacterConstructProfile } from "./types";

export type ConstructOperationalMode = "automaton" | "immobile-intellect";

export interface ConstructAbilitySemantics {
  mode: ConstructOperationalMode;
  absentAbilityIds: readonly AbilityId[];
  automaticFailureAbilityIds: readonly AbilityId[];
  interactionSkills: "immune" | "available";
  movement: "available" | "immobile";
  physicalActions: "available" | "unavailable";
}

const NONLIVING_ABSENT_ABILITY_IDS = ["VIG"] as const;

export function getConstructAbilitySemantics(
  profile: unknown,
): ConstructAbilitySemantics | undefined {
  const violations: readonly ConstructProfileValidationViolation[] =
    getConstructProfileViolations(profile);
  if (violations.length > 0) return undefined;

  const absentAbilities = (profile as CharacterConstructProfile)
    .absentAbilities;
  const absentAbilityIds: readonly AbilityId[] =
    absentAbilities === "intellect-presence"
      ? [...NONLIVING_ABSENT_ABILITY_IDS, "INT", "PRE"]
      : ["FOR", ...NONLIVING_ABSENT_ABILITY_IDS, "AGI"];

  return {
    mode:
      absentAbilities === "intellect-presence"
        ? "automaton"
        : "immobile-intellect",
    absentAbilityIds: [...absentAbilityIds],
    automaticFailureAbilityIds: [...absentAbilityIds],
    interactionSkills:
      absentAbilities === "intellect-presence" ? "immune" : "available",
    movement:
      absentAbilities === "intellect-presence" ? "available" : "immobile",
    physicalActions:
      absentAbilities === "intellect-presence" ? "available" : "unavailable",
  };
}
