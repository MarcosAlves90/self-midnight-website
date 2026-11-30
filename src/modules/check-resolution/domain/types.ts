export type CheckKind = "pericia" | "ataque" | "salvamento" | "defesa";

export const CHECK_TRAITS = ["fighting", "perception"] as const;

export type CheckTrait = (typeof CHECK_TRAITS)[number];

export function isCheckTrait(value: unknown): value is CheckTrait {
  return (
    typeof value === "string" && CHECK_TRAITS.includes(value as CheckTrait)
  );
}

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
  checkTrait?: CheckTrait;
  d20: number;
  rollSource?: "ultimate-effort";
  modifiers: readonly CheckModifier[];
  target: CheckTarget;
}

export type CheckContext = Omit<CheckRequest, "d20" | "rollSource">;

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

export interface RerollCheckRequest {
  previous: ResolutionResult;
}

export interface RerollCheckResolution {
  request: RerollCheckRequest;
  result: ResolutionResult;
}

export interface OpposedCheckSideRequest {
  label: string;
  kind: CheckKind;
  checkTrait?: CheckTrait;
  modifiers: readonly CheckModifier[];
}

export interface OpposedCheckRequest {
  first: OpposedCheckSideRequest;
  second: OpposedCheckSideRequest;
}

export interface OpposedCheckTieBreak {
  d20: number;
  winner: "first" | "second";
}

export interface OpposedCheckResolution {
  request: OpposedCheckRequest;
  first: ResolutionResult;
  second: ResolutionResult;
  winner: "first" | "second";
  tieBreak?: OpposedCheckTieBreak;
}

export interface RoutineOpposedCheckRequest {
  active: OpposedCheckSideRequest;
  routine: OpposedCheckSideRequest;
}

export interface RoutineOpposedSideResolution {
  label: string;
  modifierTotal: number;
  total: number;
  mode: "routine";
}

export interface RoutineOpposedCheckResolution {
  request: RoutineOpposedCheckRequest;
  active: ResolutionResult;
  routine: RoutineOpposedSideResolution;
  winner: "active" | "routine";
}

export interface ComparativeCheckSideRequest {
  label: string;
  rank: number;
}

export interface ComparativeCheckRequest {
  first: ComparativeCheckSideRequest;
  second: ComparativeCheckSideRequest;
}

export interface ComparativeCheckTieBreak {
  d20: number;
  winner: "first" | "second";
}

export interface ComparativeCheckResolution {
  request: ComparativeCheckRequest;
  winner: "first" | "second";
  tieBreak?: ComparativeCheckTieBreak;
}

export interface TeamworkHelperRequest {
  label: string;
  kind: CheckKind;
  checkTrait?: CheckTrait;
  modifiers: readonly CheckModifier[];
}

export interface TeamworkCheckRequest {
  leader: CheckContext;
  helpers: readonly TeamworkHelperRequest[];
}

export interface TeamworkHelperResolution {
  request: TeamworkHelperRequest;
  check: ResolutionResult;
  bonus: number;
}

export interface TeamworkCheckResolution {
  request: TeamworkCheckRequest;
  leader: ResolutionResult;
  effectiveLeader: ResolutionResult;
  helpers: readonly TeamworkHelperResolution[];
  totalHelperBonus: number;
}
