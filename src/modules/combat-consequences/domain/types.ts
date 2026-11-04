import type {
  ConditionInstance,
  SessionEvent,
  SessionState,
} from "../../session-state";
import type { SavingThrowResolution } from "../../combat-resolution";

export type CombatConsequence =
  | { kind: "damage"; amount: number; source?: string }
  | { kind: "fatigue"; amount: number; source?: string }
  | { kind: "condition"; condition: ConditionInstance };

export type SavingThrowConsequence = CombatConsequence;
export type AttackConsequence = CombatConsequence;

export interface SavingThrowConsequenceResult {
  resolution: SavingThrowResolution;
  consequence: SavingThrowConsequence;
  state: SessionState;
  event: SessionEvent | null;
  changed: boolean;
}
