export interface EncounterParticipant {
  id: string;
  label: string;
  initiative: number;
  tiebreaker?: number;
}

export interface EncounterState {
  id: string;
  started: boolean;
  round: number;
  participants: Readonly<Record<string, EncounterParticipant>>;
  initiativeOrder: readonly string[];
  activeParticipantId: string | null;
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
  | { type: "advance-turn" };
