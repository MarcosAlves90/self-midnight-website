import { getActiveEncounterParticipantIdForUser } from "@/modules/encounter-state/domain/participant-identity";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

/** Read/action admission is separate from the identity check for a specific
 * linked sheet. Table membership deliberately does not include the table GM. */
export function hasLinkedActionAccess(
  encounter: Pick<EncounterDocument, "tabletop" | "participantUserIds">,
  userId: string,
  isAdministrator: boolean,
): boolean {
  return !!userId && (encounter.participantUserIds.includes(userId) ||
    (encounter.tabletop === true && isAdministrator));
}

/** Tabletop admins administer every table, but a player action is still only
 * for the actual active sheet they own. The invite roster omits the creator. */
export function canUseOwnLinkedAction(
  encounter: Pick<EncounterDocument, "state" | "tabletop" | "participantUserIds">,
  userId: string,
  isAdministrator: boolean,
): boolean {
  return hasLinkedActionAccess(encounter, userId, isAdministrator) &&
    getActiveEncounterParticipantIdForUser(encounter.state, userId) !== null;
}
