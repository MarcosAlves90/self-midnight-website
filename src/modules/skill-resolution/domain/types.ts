import type {
  CheckModifier,
  CheckTarget,
  ResolutionResult,
} from "../../check-resolution";

export interface SkillCheckRequest {
  skillId: string;
  modifiers: readonly CheckModifier[];
  target: CheckTarget;
}

export interface SkillCheckResolution {
  request: SkillCheckRequest;
  check: ResolutionResult;
}
