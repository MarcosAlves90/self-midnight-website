export type ConditionDuration =
  | { kind: "rounds"; remaining: number }
  | { kind: "scene" }
  | { kind: "until-recovery" }
  | { kind: "permanent" };

export interface ConditionInstance {
  id: string;
  participantId: string;
  conditionId: string;
  label: string;
  components: readonly string[];
  source?: string;
  duration?: ConditionDuration;
  stage?: number;
}

export interface ParticipantSessionState {
  conditions: readonly ConditionInstance[];
  damage: number;
  fatigue: number;
}

export interface SessionState {
  participants: Readonly<Record<string, ParticipantSessionState>>;
}

export type SessionEvent =
  | { type: "apply-condition"; condition: ConditionInstance }
  | {
      type: "remove-condition";
      participantId: string;
      conditionInstanceId: string;
    }
  | {
      type: "record-damage";
      participantId: string;
      amount: number;
      source?: string;
    }
  | {
      type: "record-fatigue";
      participantId: string;
      amount: number;
      source?: string;
    };
