import type { D20Roller, ResolutionResult, RerollCheckResolution } from "../../check-resolution";
import type { SessionEvent, SessionState } from "../../session-state";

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

export type { D20Roller };
