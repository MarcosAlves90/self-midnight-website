import type {
  CheckModifier,
  CheckTarget,
  CheckTrait,
  ResolutionResult,
} from "../../check-resolution";
import type { AbsentAbilityId, SessionState } from "../../session-state";
import type { Attribute, CharacterDocument } from "@/lib/types/character";
import type { AdvantageInstance } from "@/modules/advantages/domain/types";
import type { Power } from "@/modules/powers/domain/types";

export interface AttackTarget extends CheckTarget {
  kind: "defesa";
  defenseless?: boolean;
}

export interface AttackRequest {
  attackerId: string;
  targetId: string;
  effectId: string;
  checkTrait?: CheckTrait;
  modifiers: readonly CheckModifier[];
  targetDefense: AttackTarget;
}

export type DefenselessAttackMode = "routine" | "normal";

export interface DefenselessAttackRequest {
  attack: AttackRequest;
  mode: DefenselessAttackMode;
}

export interface DefenselessAttackResolution {
  request: DefenselessAttackRequest;
  attack: AttackResolution;
  mode: DefenselessAttackMode;
  criticalHit: boolean;
}

export interface AttackResolution {
  request: AttackRequest;
  check: ResolutionResult;
  outcome: "hit" | "miss";
}

export interface AidRequest {
  supporterId: string;
  allyId: string;
  targetId: string;
  checkTrait?: CheckTrait;
  modifiers: readonly CheckModifier[];
  advantages?: readonly AdvantageInstance[];
}

export interface AidResolution {
  request: AidRequest;
  check: ResolutionResult;
  outcome: "success" | "failure";
  bonus: 0 | 2;
}

export type SavingThrowKind = "fortitude" | "resistencia" | "vontade";

export interface SavingThrowRequest {
  attackerId: string;
  targetId: string;
  effectId: string;
  save: SavingThrowKind;
  modifiers: readonly CheckModifier[];
  difficulty: CheckTarget & { kind: "cd" };
}

export interface SavingThrowResolution {
  request: SavingThrowRequest;
  check: ResolutionResult;
  outcome: "resisted" | "failed";
}

export interface CharacterSavingThrowCharacter {
  attributes: readonly Pick<Attribute, "id" | "value">[];
  defenses?: CharacterDocument["defenses"];
  powers?: readonly Power[];
  advantages?: readonly AdvantageInstance[];
}

export interface CharacterSavingThrowRequest {
  attackerId: string;
  targetId: string;
  effectId: string;
  save: SavingThrowKind;
  difficulty: CheckTarget & { kind: "cd" };
  character: CharacterSavingThrowCharacter;
  modifiers?: readonly CheckModifier[];
  session?: SessionState;
  participantId?: string;
}

export interface CharacterSavingThrowResolution {
  request: CharacterSavingThrowRequest;
  savingThrow: SavingThrowResolution;
}

export interface CharacterSavingThrowAutomaticFailure {
  request: CharacterSavingThrowRequest;
  savingThrow: SavingThrowRequest;
  absentAbilities: readonly AbsentAbilityId[];
  outcome: "failed";
  explanation: string;
}

export type CharacterSavingThrowOutcome =
  | {
      kind: "resolved";
      result: CharacterSavingThrowResolution;
    }
  | ({ kind: "automatic-failure" } & CharacterSavingThrowAutomaticFailure);
