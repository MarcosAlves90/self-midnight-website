import type {
  D20Roller,
  RerollCheckResolution,
} from "../../check-resolution";
import type { SessionEvent, SessionState } from "../../session-state";
import type {
  CheckKind,
  CheckModifier,
  ResolutionResult,
} from "../../check-resolution";

export type ExtraEffortBonusRequest =
  | {
      participantId: string;
      turnKey: string;
      checkKind: CheckKind;
      mode: "circumstance";
    }
  | {
      participantId: string;
      turnKey: string;
      checkKind: CheckKind;
      mode: "increase-bonus";
      currentValue: 2;
    }
  | {
      participantId: string;
      turnKey: string;
      checkKind: CheckKind;
      mode: "reduce-penalty";
      currentValue: -2 | -5;
    };

export interface ExtraEffortBonusResult {
  request: ExtraEffortBonusRequest;
  checkKind: CheckKind;
  modifier: CheckModifier;
  session: SessionState;
  event: Extract<SessionEvent, { type: "use-extra-effort" }>;
}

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
