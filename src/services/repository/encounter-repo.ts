import {
  applyEncounterEvent,
  assertEncounterCreationAuthorized,
  type EncounterEvent,
  type EncounterState,
  createEncounterState,
} from "@/modules/encounter-state";

export interface EncounterParticipantDraft {
  userId: string;
  label: string;
  initiative: number;
  tiebreaker?: number;
}

export type EncounterStatus = "active" | "ended";

export interface EncounterDocument {
  id: string;
  adminId: string;
  title: string;
  participantUserIds: readonly string[];
  state: EncounterState;
  status: EncounterStatus;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateEncounterInput {
  title: string;
  participants: readonly EncounterParticipantDraft[];
}

export type EncounterUnsubscribe = () => void;

export interface EncounterRepository {
  createEncounter(input: CreateEncounterInput): Promise<EncounterDocument>;
  onAvailableEncounters(
    callback: (encounters: EncounterDocument[]) => void,
    onError?: (error: Error) => void,
  ): EncounterUnsubscribe;
  applyEvent(
    encounterId: string,
    event: EncounterEvent,
  ): Promise<EncounterDocument>;
}

export function createPublishedEncounterState(
  encounterId: string,
  participants: readonly EncounterParticipantDraft[],
): EncounterState {
  if (participants.length === 0) {
    throw new Error("o encontro exige ao menos um participante");
  }

  const participantIds = new Set<string>();
  let state = createEncounterState(encounterId);

  for (const participant of participants) {
    if (!participant.userId.trim()) {
      throw new Error("o participante exige um usuário");
    }
    if (!participant.label.trim()) {
      throw new Error("o participante exige um nome");
    }
    if (participantIds.has(participant.userId)) {
      throw new Error("os participantes devem ser únicos");
    }

    participantIds.add(participant.userId);
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id: participant.userId,
        label: participant.label.trim(),
        initiative: participant.initiative,
        ...(participant.tiebreaker === undefined
          ? {}
          : { tiebreaker: participant.tiebreaker }),
      },
    }).state;
  }

  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

export function assertEncounterTitle(title: string): string {
  const normalized = title.trim();
  if (!normalized) throw new Error("o encontro exige um título");
  return normalized;
}

export function createEncounterDocument(
  input: CreateEncounterInput,
  id: string,
  adminId: string,
  now = new Date(),
): EncounterDocument {
  const title = assertEncounterTitle(input.title);
  const state = createPublishedEncounterState(id, input.participants);
  const participantUserIds = input.participants.map(
    (participant) => participant.userId,
  );

  return {
    id,
    adminId,
    title,
    participantUserIds,
    state,
    status: "active",
    version: 1,
    createdAt: now,
    updatedAt: now,
  };
}

export { assertEncounterCreationAuthorized };
