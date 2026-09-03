import type {
  CheckModifier,
  CheckTarget,
  ComparativeCheckTieBreak,
  OpposedCheckTieBreak,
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

export interface ChooseOneSkillCheckResolution extends SkillCheckResolution {
  mode: "choose-one";
}

export interface ChooseTwentySkillCheckResolution extends SkillCheckResolution {
  mode: "choose-twenty";
}

export interface SkillMasteryCheckRequest {
  skill: SkillCheckRequest;
  masteredSkillIds: readonly string[];
}

export interface SkillMasteryCheckResolution {
  request: SkillMasteryCheckRequest;
  check: ResolutionResult;
  mode: "skill-mastery";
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

export interface CharacterSkillMasteryCheckRequest {
  skill: CharacterSkillCheckRequest;
  masteredSkillIds: readonly string[];
}

export interface CharacterSkillMasteryCheckResolution {
  request: CharacterSkillMasteryCheckRequest;
  skill: SkillMasteryCheckResolution;
}

export interface CharacterRoutineSkillCheckResolution {
  request: CharacterSkillCheckRequest;
  skill: RoutineSkillCheckResolution;
}

export interface CharacterChooseOneSkillCheckResolution {
  request: CharacterSkillCheckRequest;
  skill: ChooseOneSkillCheckResolution;
}

export interface CharacterChooseTwentySkillCheckResolution {
  request: CharacterSkillCheckRequest;
  skill: ChooseTwentySkillCheckResolution;
}

export interface SkillModifierProjectionInput {
  skill: Skill;
  attributes: readonly Attribute[];
}

export interface CharacterSkillParticipantRequest {
  actorId: string;
  label: string;
  skill: Skill;
  attributes: readonly Attribute[];
  modifiers?: readonly CheckModifier[];
}

export type CharacterOpposedSkillSideRequest = CharacterSkillParticipantRequest;

export interface CharacterOpposedSkillCheckRequest {
  first: CharacterOpposedSkillSideRequest;
  second: CharacterOpposedSkillSideRequest;
}

export interface CharacterOpposedSkillSideResolution {
  actorId: string;
  skillId: string;
  check: ResolutionResult;
}

export interface CharacterOpposedSkillCheckResolution {
  request: CharacterOpposedSkillCheckRequest;
  first: CharacterOpposedSkillSideResolution;
  second: CharacterOpposedSkillSideResolution;
  winner: "first" | "second";
  tieBreak?: OpposedCheckTieBreak;
}

export interface CharacterTeamworkCheckRequest {
  leader: CharacterSkillParticipantRequest;
  helpers: readonly CharacterSkillParticipantRequest[];
  target: CheckTarget;
}

export interface CharacterTeamworkLeaderResolution {
  actorId: string;
  skillId: string;
  check: ResolutionResult;
}

export interface CharacterTeamworkHelperResolution {
  actorId: string;
  skillId: string;
  check: ResolutionResult;
  bonus: number;
}

export interface CharacterTeamworkCheckResolution {
  request: CharacterTeamworkCheckRequest;
  leader: CharacterTeamworkLeaderResolution;
  effectiveLeader: CharacterTeamworkLeaderResolution;
  helpers: readonly CharacterTeamworkHelperResolution[];
  totalHelperBonus: number;
}

export interface CharacterComparativeSkillSideRequest {
  actorId: string;
  label: string;
  skill: Skill;
}

export interface CharacterComparativeSkillCheckRequest {
  first: CharacterComparativeSkillSideRequest;
  second: CharacterComparativeSkillSideRequest;
}

export interface CharacterComparativeSkillSideResolution {
  actorId: string;
  skillId: string;
  rank: number;
}

export interface CharacterComparativeSkillCheckResolution {
  request: CharacterComparativeSkillCheckRequest;
  first: CharacterComparativeSkillSideResolution;
  second: CharacterComparativeSkillSideResolution;
  winner: "first" | "second" | "tie";
  tieBreak?: ComparativeCheckTieBreak;
}
