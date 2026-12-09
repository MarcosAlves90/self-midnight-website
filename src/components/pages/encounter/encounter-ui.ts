import {
  getActiveEncounterParticipantIdForUser,
  getEncounterParticipantUserId,
  type EncounterParticipant,
  type EncounterState,
} from "@/modules/encounter-state";
import type { UserProfile } from "@/services/user-service";

export function getEncounterActorParticipantId(
  state: Pick<EncounterState, "activeParticipantId" | "participants">,
  currentUserId: string,
): string | null {
  return getActiveEncounterParticipantIdForUser(state, currentUserId);
}


export function getEncounterParticipantRole(
  participant: EncounterParticipant | undefined,
  userId: string,
): "own" | "gm" | "other" {
  if (!participant || participant.kind === "object") return "other";
  if (participant.npcCampaignId) return "gm";
  return userId !== "" && getEncounterParticipantUserId(participant) === userId
    ? "own"
    : "other";
}

/**
 * A moderator can manage the map without assuming a guest's linked sheet.
 * Scene-only participants and campaign NPCs remain available to the GM.
 */
export function canPlayEncounterParticipant(
  participant: EncounterParticipant | undefined,
  userId: string,
  isGm: boolean,
): boolean {
  if (!participant || participant.kind === "object") return false;
  const role = getEncounterParticipantRole(participant, userId);
  return role === "own" ||
    (isGm && (role === "gm" || !participant.characterId));
}

export function getUserDisplayName(
  user: Pick<UserProfile, "id" | "displayName" | "email">,
): string {
  const displayName = user.displayName?.trim();
  if (displayName) return displayName;

  const email = user.email?.trim();
  if (email) return email;

  return user.id;
}

export function parseEncounterInitiative(value: string): number | null {
  const normalized = value.trim();
  if (!normalized) return null;

  const initiative = Number(normalized);
  return Number.isInteger(initiative) && Number.isFinite(initiative)
    ? initiative
    : null;
}
