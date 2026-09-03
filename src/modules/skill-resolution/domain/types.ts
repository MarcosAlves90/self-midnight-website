import type {
  CheckModifier,
  CheckTarget,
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
