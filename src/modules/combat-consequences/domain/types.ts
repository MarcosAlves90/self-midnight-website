import type {
  ConditionInstance,
  SessionEvent,
  SessionState,
} from "../../session-state";
import type { SavingThrowResolution } from "../../combat-resolution";

export type SavingThrowConsequence =
  | { kind: "damage"; amount: number; source?: string }
  | { kind: "fatigue"; amount: number; source?: string }
  | { kind: "condition"; condition: ConditionInstance };

export interface SavingThrowConsequenceResult {
  resolution: SavingThrowResolution;
  consequence: SavingThrowConsequence;
  state: SessionState;
  event: SessionEvent | null;
  changed: boolean;
}
