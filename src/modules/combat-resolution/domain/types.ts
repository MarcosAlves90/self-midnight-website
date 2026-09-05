import type {
  CheckModifier,
  CheckTarget,
  CheckTrait,
  ResolutionResult,
} from "../../check-resolution";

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
