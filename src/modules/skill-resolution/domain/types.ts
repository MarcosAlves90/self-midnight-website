import type {
  CheckModifier,
  CheckTarget,
  ResolutionResult,
} from "../../check-resolution";
import type { Attribute, Skill } from "@/lib/types/character";

export interface SkillCheckRequest {
  skillId: string;
  modifiers: readonly CheckModifier[];
  target: CheckTarget;
}

export interface SkillCheckResolution {
  request: SkillCheckRequest;
  check: ResolutionResult;
}

export interface RoutineSkillCheckResolution extends SkillCheckResolution {
  mode: "routine";
}

export interface CharacterSkillCheckRequest {
  skillId: string;
  skills: readonly Skill[];
  attributes: readonly Attribute[];
  target: CheckTarget;
  modifiers?: readonly CheckModifier[];
}

export interface CharacterSkillCheckResolution {
  request: CharacterSkillCheckRequest;
  skill: SkillCheckResolution;
}

export interface SkillModifierProjectionInput {
  skill: Skill;
  attributes: readonly Attribute[];
}
