import type { EncounterParticipant, EncounterState } from "./types";

/**
 * Builds an opaque key for one character instance in an encounter.
 * The encoded segments avoid ambiguity when ids contain the separator.
 */
export function createCharacterEncounterParticipantId(
  userId: string,
  characterId: string,
): string {
  const normalizedUserId = userId.trim();
  const normalizedCharacterId = characterId.trim();
  if (!normalizedUserId || !normalizedCharacterId) {
    throw new Error(
      "encounter participant identity requires user and character",
    );
  }
  return `character:${encodeURIComponent(normalizedUserId)}:${encodeURIComponent(normalizedCharacterId)}`;
}

/**
 * Legacy encounter documents used the account id as the participant key and
 * have no explicit owner field. New documents persist userId separately.
 */
export function getEncounterParticipantUserId(
  participant: Pick<EncounterParticipant, "id" | "kind" | "userId">,
): string {
  if (participant.kind === "object") return "";
  const userId = participant.userId?.trim();
  return userId || participant.id;
}

export function getActiveEncounterParticipantIdForUser(
  state: Pick<EncounterState, "activeParticipantId" | "participants">,
  userId: string,
): string | null {
  const participantId = state.activeParticipantId;
  if (!participantId) return null;
  const participant = state.participants[participantId];
  if (!participant) return null;
  if (participant.kind === "object") return null;
  return getEncounterParticipantUserId(participant) === userId
    ? participantId
    : null;
}

export function isEncounterParticipantOwnedBy(
  state: Pick<EncounterState, "participants">,
  participantId: string,
  userId: string,
): boolean {
  const participant = state.participants[participantId];
  return (
    participant !== undefined &&
    participant.kind !== "object" &&
    getEncounterParticipantUserId(participant) === userId
  );
}

export function hasEncounterParticipant(
  state: Pick<EncounterState, "participants">,
  participantId: string,
): boolean {
  return Object.prototype.hasOwnProperty.call(
    state.participants,
    participantId,
  );
}
