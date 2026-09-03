import type { D20Roller, ResolutionResult, RerollCheckResolution } from "../../check-resolution";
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
  | "fatigado"
  | "atordoado";

export interface HeroPointRecoveryRequest {
  participantId: string;
  conditionInstanceId: string;
}

export interface HeroPointRecoveryResult {
  request: HeroPointRecoveryRequest;
  recoveredCondition: ConditionInstance;
  session: SessionState;
  events: readonly [
    Extract<SessionEvent, { type: "spend-hero-point" }>,
    Extract<SessionEvent, { type: "remove-condition" }>,
  ];
}

export type { D20Roller };
