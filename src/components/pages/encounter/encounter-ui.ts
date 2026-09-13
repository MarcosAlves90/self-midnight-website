import {
  getActiveEncounterParticipantIdForUser,
  type EncounterState,
} from "@/modules/encounter-state";
import type { UserProfile } from "@/services/user-service";

export function getEncounterActorParticipantId(
  state: Pick<EncounterState, "activeParticipantId" | "participants">,
  currentUserId: string,
): string | null {
  return getActiveEncounterParticipantIdForUser(state, currentUserId);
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
