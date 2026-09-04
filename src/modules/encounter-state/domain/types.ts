export interface EncounterParticipant {
  id: string;
  label: string;
  initiative: number;
  tiebreaker?: number;
}

export type EncounterActionType =
  | "standard"
  | "move"
  | "full"
  | "free"
  | "reaction";

export interface EncounterReactionTrigger {
  id: string;
  kind: string;
  participantId: string;
  sourceParticipantId?: string;
}

export type EncounterActionConversion = {
  from: "standard";
  to: "move";
};

export type EncounterGrantableActionType = "standard" | "move";

export interface ActionBudget {
  standard: number;
  move: number;
  free: number;
}

export interface EncounterState {
  id: string;
  started: boolean;
  round: number;
  participants: Readonly<Record<string, EncounterParticipant>>;
  initiativeOrder: readonly string[];
  activeParticipantId: string | null;
  actionsByParticipant: Readonly<Record<string, ActionBudget>>;
  cureUseTurnByParticipant?: Readonly<Record<string, string>>;
  reactionTriggersById?: Readonly<Record<string, EncounterReactionTrigger>>;
}

export type EncounterEvent =
  | { type: "add-participant"; participant: EncounterParticipant }
  | { type: "remove-participant"; participantId: string }
  | {
      type: "set-initiative";
      participantId: string;
      initiative: number;
      tiebreaker?: number;
    }
  | { type: "start-encounter" }
  | {
      type: "spend-action";
      participantId: string;
      actionType: EncounterActionType;
      reactionTrigger?: EncounterReactionTrigger;
    }
  | {
      type: "record-reaction-trigger";
      trigger: EncounterReactionTrigger;
    }
  | {
      type: "record-cure-use";
      participantId: string;
      turnKey: string;
    }
  | ({
      type: "convert-action";
      participantId: string;
    } & EncounterActionConversion)
  | {
      type: "grant-action";
      participantId: string;
      actionType: EncounterGrantableActionType;
      source: "extra-effort";
    }
  | { type: "advance-turn" };
