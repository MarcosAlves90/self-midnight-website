import type {
  D20Roller,
  RerollCheckResolution,
} from "../../check-resolution";
import type {
  SavingThrowRequest,
  SavingThrowResolution,
} from "../../combat-resolution";
import type {
  AttackExecutionRequest,
  AttackExecutionResult,
} from "../../combat-actions";
import type { EncounterState } from "../../encounter-state";
import type { SessionEvent, SessionState } from "../../session-state";
import type {
  CheckKind,
  CheckModifier,
  ResolutionResult,
} from "../../check-resolution";
import type {
  CharacterOpposedSkillCheckRequest,
  CharacterOpposedSkillCheckResolution,
  CharacterSkillCheckRequest,
  CharacterSkillCheckResolution,
  CharacterSkillMasteryCheckRequest,
  CharacterSkillMasteryCheckResolution,
  CharacterTeamworkCheckRequest,
  CharacterTeamworkCheckResolution,
} from "../../skill-resolution";
import type {
  PowerAttackUseRequest,
  PowerAttackUseResult,
  PowerSavingThrowUseRequest,
  PowerSavingThrowWithSessionResult,
} from "../../power-uses";
import type { Power, PowerEffectProfile } from "../../powers";

export type ExtraEffortBonusRequest =
  | {
      participantId: string;
      turnKey: string;
      checkKind: CheckKind;
      mode: "circumstance";
    }
  | {
      participantId: string;
      turnKey: string;
      checkKind: CheckKind;
      mode: "increase-bonus";
      currentValue: 2;
    }
  | {
      participantId: string;
      turnKey: string;
      checkKind: CheckKind;
      mode: "reduce-penalty";
      currentValue: -2 | -5;
    };

export interface ExtraEffortBonusResult {
  request: ExtraEffortBonusRequest;
  checkKind: CheckKind;
  modifier: CheckModifier;
  session: SessionState;
  event: Extract<SessionEvent, { type: "use-extra-effort" }>;
}

export type ExtraEffortAttackBonusRequest = ExtraEffortBonusRequest & {
  checkKind: "ataque";
};

export interface ExtraEffortAttackRequest {
  extraEffort: ExtraEffortAttackBonusRequest;
  attack: AttackExecutionRequest;
}

export interface ExtraEffortAttackResult {
  request: ExtraEffortAttackRequest;
  bonus: ExtraEffortBonusResult;
  attack: AttackExecutionResult;
  session: SessionState;
  encounter: EncounterState;
}

export type ExtraEffortSavingThrowBonusRequest = ExtraEffortBonusRequest & {
  checkKind: "salvamento";
};

export interface ExtraEffortSavingThrowRequest {
  extraEffort: ExtraEffortSavingThrowBonusRequest;
  savingThrow: SavingThrowRequest;
}

export interface ExtraEffortSavingThrowResult {
  request: ExtraEffortSavingThrowRequest;
  bonus: ExtraEffortBonusResult;
  resolution: SavingThrowResolution;
  session: SessionState;
}

export type ExtraEffortSkillBonusRequest = ExtraEffortBonusRequest & {
  checkKind: "pericia";
};

export interface ExtraEffortSkillRequest {
  extraEffort: ExtraEffortSkillBonusRequest;
  participantId: string;
  skill: CharacterSkillCheckRequest;
}

export interface ExtraEffortSkillResult {
  request: ExtraEffortSkillRequest;
  bonus: ExtraEffortBonusResult;
  resolution: CharacterSkillCheckResolution;
  session: SessionState;
}

export interface ExtraEffortSkillMasteryRequest {
  extraEffort: ExtraEffortSkillBonusRequest;
  participantId: string;
  skill: CharacterSkillMasteryCheckRequest;
}

export interface ExtraEffortSkillMasteryResult {
  request: ExtraEffortSkillMasteryRequest;
  bonus: ExtraEffortBonusResult;
  resolution: CharacterSkillMasteryCheckResolution;
  session: SessionState;
}

export interface ExtraEffortOpposedSkillRequest {
  extraEffort: ExtraEffortSkillBonusRequest;
  participantId: string;
  side: "first" | "second";
  opposed: CharacterOpposedSkillCheckRequest;
}

export interface ExtraEffortOpposedSkillResult {
  request: ExtraEffortOpposedSkillRequest;
  bonus: ExtraEffortBonusResult;
  resolution: CharacterOpposedSkillCheckResolution;
  session: SessionState;
}

export type ExtraEffortTeamworkParticipant =
  | { role: "leader" }
  | { role: "helper"; index: number };

export interface ExtraEffortTeamworkRequest {
  extraEffort: ExtraEffortSkillBonusRequest;
  participantId: string;
  participant: ExtraEffortTeamworkParticipant;
  teamwork: CharacterTeamworkCheckRequest;
}

export interface ExtraEffortTeamworkResult {
  request: ExtraEffortTeamworkRequest;
  bonus: ExtraEffortBonusResult;
  resolution: CharacterTeamworkCheckResolution;
  session: SessionState;
}

export interface ExtraEffortPowerSavingThrowRequest {
  participantId: string;
  turnKey: string;
  use: PowerSavingThrowUseRequest;
}

export interface ExtraEffortPowerSavingThrowResult {
  request: ExtraEffortPowerSavingThrowRequest;
  power: ExtraEffortPowerResult;
  use: PowerSavingThrowWithSessionResult;
  session: SessionState;
  encounter: EncounterState;
}

export interface ExtraEffortPowerStuntSavingThrowRequest {
  participantId: string;
  turnKey: string;
  alternativePowerId: string;
  alternativeEffectId: string;
  use: PowerSavingThrowUseRequest;
}

export interface ExtraEffortPowerStuntSavingThrowResult {
  request: ExtraEffortPowerStuntSavingThrowRequest;
  power: ExtraEffortPowerStuntResult;
  use: PowerSavingThrowWithSessionResult;
  session: SessionState;
  encounter: EncounterState;
}

export interface ExtraEffortPowerStuntAttackRequest {
  participantId: string;
  turnKey: string;
  alternativePowerId: string;
  alternativeEffectId: string;
  use: PowerAttackUseRequest;
}

export interface ExtraEffortPowerStuntAttackResult {
  request: ExtraEffortPowerStuntAttackRequest;
  power: ExtraEffortPowerStuntResult;
  attack: PowerAttackUseResult;
  session: SessionState;
  encounter: EncounterState;
}

export interface ExtraEffortPowerRequest {
  participantId: string;
  turnKey: string;
  power: Power;
  effectId: string;
}

export interface ExtraEffortPowerResult {
  request: ExtraEffortPowerRequest;
  powerId: string;
  effectId: string;
  effect: PowerEffectProfile;
  enhancedEffect: PowerEffectProfile;
  expires: "start-of-next-turn";
  session: SessionState;
  event: Extract<SessionEvent, { type: "use-extra-effort" }>;
}

export interface ExtraEffortPowerStuntRequest {
  participantId: string;
  turnKey: string;
  power: Power;
  alternativePowerId: string;
  alternativeEffectId: string;
}

export interface ExtraEffortPowerStuntResult {
  request: ExtraEffortPowerStuntRequest;
  powerId: string;
  alternativePowerId: string;
  alternative: Power;
  effectId: string;
  effect: PowerEffectProfile;
  expires: "end-of-scene-or-effect-duration";
  session: SessionState;
  event: Extract<SessionEvent, { type: "use-extra-effort" }>;
}

export interface ExtraEffortSaveRequest {
  participantId: string;
  turnKey: string;
  savingThrow: SavingThrowRequest;
}

export interface ExtraEffortSaveResult {
  request: ExtraEffortSaveRequest;
  resolution: SavingThrowResolution;
  session: SessionState;
  event: Extract<SessionEvent, { type: "use-extra-effort" }>;
}

export interface ExtraEffortSpeedRequest {
  participantId: string;
  turnKey: string;
  currentRank: number;
}

export interface ExtraEffortSpeedResult {
  request: ExtraEffortSpeedRequest;
  currentRank: number;
  effectiveRank: number;
  expires: "start-of-next-turn";
  session: SessionState;
  event: Extract<SessionEvent, { type: "use-extra-effort" }>;
}

export interface ExtraEffortStrengthRequest {
  participantId: string;
  turnKey: string;
  currentRank: number;
}

export interface ExtraEffortStrengthResult {
  request: ExtraEffortStrengthRequest;
  currentRank: number;
  effectiveRank: number;
  expires: "start-of-next-turn";
  session: SessionState;
  event: Extract<SessionEvent, { type: "use-extra-effort" }>;
}

export interface ExtraEffortRerollRequest {
  participantId: string;
  turnKey: string;
  previous: ResolutionResult;
}

export interface ExtraEffortRerollResult {
  request: ExtraEffortRerollRequest;
  reroll: RerollCheckResolution;
  rerolledD20: number;
  session: SessionState;
  event: Extract<SessionEvent, { type: "use-extra-effort" }>;
}

export type { D20Roller };
