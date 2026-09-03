import type {
  D20Roller,
  RerollCheckResolution,
} from "../../check-resolution";
import type { SessionEvent, SessionState } from "../../session-state";
import type { ResolutionResult } from "../../check-resolution";

export interface ExtraEffortRerollRequest {
  participantId: string;
  turnKey: string;
  previous: ResolutionResult;
}

export interface ExtraEffortRerollResult {
  request: ExtraEffortRerollRequest;
  reroll: RerollCheckResolution;
  rerolledD20: number;
  session: SessionState;
  event: Extract<SessionEvent, { type: "use-extra-effort" }>;
}

export type { D20Roller };
