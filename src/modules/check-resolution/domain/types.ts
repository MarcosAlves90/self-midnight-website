export type CheckKind =
  | "pericia"
  | "ataque"
  | "salvamento"
  | "defesa";

export interface CheckModifier {
  label: string;
  value: number;
}

export interface CheckTarget {
  label: string;
  value: number;
  kind: "cd" | "defesa";
}

export interface CheckRequest {
  kind: CheckKind;
  d20: number;
  modifiers: readonly CheckModifier[];
  target: CheckTarget;
}

export type NaturalResult =
  | "none"
  | "critical-success"
  | "attack-threat"
  | "attack-failure";

export interface ResolutionResult {
  request: CheckRequest;
  modifierTotal: number;
  total: number;
  margin: number;
  degree: number;
  outcome: "success" | "failure";
  naturalResult: NaturalResult;
  explanation: string;
}
