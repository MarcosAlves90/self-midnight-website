import type {
  CheckModifier,
  CheckTarget,
  ResolutionResult,
} from "../../check-resolution";

export interface AttackRequest {
  attackerId: string;
  targetId: string;
  effectId: string;
  modifiers: readonly CheckModifier[];
  targetDefense: CheckTarget & { kind: "defesa" };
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
