import type { AbilityId } from "@/modules/session-state";
import {
  getConstructProfileViolations,
  type ConstructProfileValidationViolation,
} from "./construct-profile";
import { CONSTRUCT_BUYBACK_ABILITIES, type CharacterConstructProfile } from "./types";

export type ConstructOperationalMode = "automaton" | "immobile-intellect";

export interface ConstructAbilitySemantics {
  mode: ConstructOperationalMode;
  basePair: CharacterConstructProfile["absentAbilities"];
  intelligence: "unintelligent" | "intelligent";
  selfAwareness: "non-sentient" | "sentient";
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

  const construct = profile as CharacterConstructProfile;
  const missing: readonly AbilityId[] = CONSTRUCT_BUYBACK_ABILITIES[construct.absentAbilities];
  const restored = new Set<AbilityId>(construct.restoredAbilities);
  const baseMissing: readonly AbilityId[] = construct.absentAbilities === "strength-agility"
    ? ["FOR", ...NONLIVING_ABSENT_ABILITY_IDS, "AGI"] : [...NONLIVING_ABSENT_ABILITY_IDS, ...missing];
  const absentAbilityIds = baseMissing.filter((id) => !restored.has(id));
  const absent = new Set(absentAbilityIds);
  const canMove = !absent.has("FOR") && !absent.has("AGI");
  const intelligent = !absent.has("INT");
  const sentient = intelligent && !absent.has("PRE");
  return {
    basePair: construct.absentAbilities,
    mode: construct.absentAbilities === "intellect-presence" ? "automaton" : "immobile-intellect",
    intelligence: intelligent ? "intelligent" : "unintelligent",
    selfAwareness: sentient ? "sentient" : "non-sentient",
    absentAbilityIds,
    automaticFailureAbilityIds: [...absentAbilityIds],
    interactionSkills: intelligent ? "available" : "immune",
    movement: canMove ? "available" : "immobile",
    physicalActions: canMove ? "available" : "unavailable",
  };
}
