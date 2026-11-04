import type {
  D20Roller,
  ResolutionResult,
  RerollCheckResolution,
} from "../../check-resolution";
import type {
  ConditionInstance,
  SessionEvent,
  SessionState,
} from "../../session-state";

export interface HeroPointRerollRequest {
  participantId: string;
  previous: ResolutionResult;
}

export interface HeroPointRerollResult {
  request: HeroPointRerollRequest;
  reroll: RerollCheckResolution;
  rerolledD20: number;
  session: SessionState;
  event: Extract<SessionEvent, { type: "spend-hero-point" }>;
}

export type HeroPointRecoverableConditionId =
  | "tonto"
  | "dazed"
  | "abatido"
  | "staggered"
  | "fatigado"
  | "fatigued"
  | "atordoado"
  | "stunned"
  | "exausto"
  | "exhausted";

export interface HeroPointRecoveryRequest {
  participantId: string;
  conditionInstanceId: string;
}

export type HeroPointRecoveryEvents =
  | readonly [
      Extract<SessionEvent, { type: "spend-hero-point" }>,
      Extract<SessionEvent, { type: "remove-condition" }>,
    ]
  | readonly [
      Extract<SessionEvent, { type: "spend-hero-point" }>,
      Extract<SessionEvent, { type: "remove-condition" }>,
      Extract<SessionEvent, { type: "apply-condition" }>,
    ];

export interface HeroPointRecoveryResult {
  request: HeroPointRecoveryRequest;
  mode: "removed" | "downgraded";
  recoveredCondition: ConditionInstance;
  replacementCondition?: ConditionInstance;
  session: SessionState;
  events: HeroPointRecoveryEvents;
}

export type { D20Roller };
