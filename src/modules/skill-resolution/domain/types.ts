import type { EideticSkillUse } from "./eidetic-memory";
import type {
  CheckModifier,
  CheckTarget,
  CheckTrait,
  ComparativeCheckTieBreak,
  OpposedCheckTieBreak,
  ResolutionResult,
} from "../../check-resolution";
import type { Attribute, Skill } from "@/lib/types/character";
import type { AdvantageInstance } from "../../advantages";
import type { AbilityId, SessionState } from "../../session-state";

export interface SkillCheckRequest {
  skillId: string;
  checkTrait?: CheckTrait;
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

export interface ExpertiseUntrainedAdjudication {
  taskContext: string;
  gmApproved: boolean;
}

export interface CharacterSkillCheckRequest {
  skillId: string;
  skills: readonly Skill[];
  attributes: readonly Attribute[];
  /** From the actual sheet; never a field accepted from an encounter command. */
  advantages?: readonly AdvantageInstance[];
  target: CheckTarget;
  targetMode?: "difficulty" | "passive-opposition";
  expertiseUntrainedAdjudication?: ExpertiseUntrainedAdjudication;
  /** Explicit scope of the check, confirmed by the table; does not alter the sheet. */
  eideticUse?: EideticSkillUse;
  /** Opt-in for a failed roll with consequences, confirmed by the table. */
  useSecondChance?: boolean;
  modifiers?: readonly CheckModifier[];
  session?: SessionState;
  participantId?: string;
  checkTrait?: CheckTrait;
}

export interface CharacterSkillCheckResolution {
  request: CharacterSkillCheckRequest;
  skill: SkillCheckResolution;
  secondChance?: { first: number; second: number };
}

export interface CharacterSkillCheckAutomaticFailure<
  TRequest = CharacterSkillCheckRequest,
> {
  request: TRequest;
  skill: SkillCheckRequest;
  requiredAbilityId: AbilityId;
  outcome: "failure";
  explanation: string;
}

export type CharacterSkillCheckOutcome =
  | {
      kind: "resolved";
      result: CharacterSkillCheckResolution;
    }
  | ({ kind: "automatic-failure" } & CharacterSkillCheckAutomaticFailure);

export type CharacterFixedSkillCheckMode =
  | "routine"
  | "choose-one"
  | "choose-twenty";

export interface CharacterFixedSkillCheckResolution {
  request: CharacterSkillCheckRequest;
  skill:
    | RoutineSkillCheckResolution
    | ChooseOneSkillCheckResolution
    | ChooseTwentySkillCheckResolution;
}

export type CharacterFixedSkillCheckOutcome =
  | {
      kind: "resolved";
      result: CharacterFixedSkillCheckResolution;
    }
  | ({
      kind: "automatic-failure";
      mode: CharacterFixedSkillCheckMode;
    } & CharacterSkillCheckAutomaticFailure);

export interface CharacterSkillMasteryCheckRequest {
  skill: CharacterSkillCheckRequest;
  masteredSkillIds: readonly string[];
}

export interface CharacterSkillMasteryCheckResolution {
  request: CharacterSkillMasteryCheckRequest;
  skill: SkillMasteryCheckResolution;
}

export type CharacterSkillMasteryCheckOutcome =
  | {
      kind: "resolved";
      result: CharacterSkillMasteryCheckResolution;
    }
  | ({
      kind: "automatic-failure";
      mode: "skill-mastery";
    } & CharacterSkillCheckAutomaticFailure<CharacterSkillMasteryCheckRequest>);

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
  session?: SessionState;
  participantId?: string;
  checkTrait?: CheckTrait;
}

export interface CharacterSkillParticipantRequest {
  actorId: string;
  label: string;
  skill: Skill;
  attributes: readonly Attribute[];
  advantages?: readonly AdvantageInstance[];
  modifiers?: readonly CheckModifier[];
  session?: SessionState;
  checkTrait?: CheckTrait;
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

export interface CharacterOpposedSkillAutomaticFailure {
  side: "first" | "second";
  actorId: string;
  skillId: string;
  requiredAbilityId: AbilityId;
  outcome: "failure";
  explanation: string;
}

export type CharacterOpposedSkillCheckOutcome =
  | {
      kind: "resolved";
      result: CharacterOpposedSkillCheckResolution;
    }
  | {
      kind: "automatic-failure";
      request: CharacterOpposedSkillCheckRequest;
      failures: readonly CharacterOpposedSkillAutomaticFailure[];
      winner: "first" | "second" | "none";
      explanation: string;
    };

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

export interface CharacterTeamworkAutomaticFailure {
  role: "leader" | "helper";
  helperIndex: number | undefined;
  actorId: string;
  skillId: string;
  requiredAbilityId: AbilityId;
  outcome: "failure";
  explanation: string;
}

export type CharacterTeamworkCheckOutcome =
  | {
      kind: "resolved";
      result: CharacterTeamworkCheckResolution;
    }
  | {
      kind: "automatic-failure";
      request: CharacterTeamworkCheckRequest;
      failures: readonly CharacterTeamworkAutomaticFailure[];
      explanation: string;
    };

export interface CharacterComparativeSkillSideRequest {
  actorId: string;
  label: string;
  skill: Skill;
  session?: SessionState;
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
  winner: "first" | "second";
  tieBreak?: ComparativeCheckTieBreak;
}

export interface CharacterComparativeSkillAutomaticFailure {
  side: "first" | "second";
  actorId: string;
  skillId: string;
  requiredAbilityId: AbilityId;
  outcome: "failure";
  explanation: string;
}

export type CharacterComparativeSkillCheckOutcome =
  | {
      kind: "resolved";
      result: CharacterComparativeSkillCheckResolution;
    }
  | {
      kind: "automatic-failure";
      request: CharacterComparativeSkillCheckRequest;
      failures: readonly CharacterComparativeSkillAutomaticFailure[];
      winner: "first" | "second" | "none";
      explanation: string;
    };
