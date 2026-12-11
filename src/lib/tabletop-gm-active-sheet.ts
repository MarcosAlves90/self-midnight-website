import type { Firestore, Transaction } from "firebase-admin/firestore";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { TabletopError } from "@/services/repository/tabletop-roster";
import {
  assertEligibleTabletopAccount,
  isTabletopAccountDocumentId,
  readTabletopOwnedSheet,
} from "@/lib/tabletop-account-access";

export const TABLETOP_GM_SHEET_UNAVAILABLE = "As ações desta ficha não estão disponíveis.";

/** Do not expose whether a scoped sheet is missing, hidden, frozen, or being removed. */
export async function readEligibleGmTabletopSheet(
  db: Firestore,
  transaction: Transaction,
  gmId: string,
  ownerId: string,
  characterId: string,
) {
  try {
    await assertEligibleTabletopAccount(db, transaction, ownerId);
    return await readTabletopOwnedSheet(db, transaction, ownerId, characterId, gmId);
  } catch (error) {
    if (error instanceof TabletopError && [400, 403, 404, 409].includes(error.status))
      throw new TabletopError(403, TABLETOP_GM_SHEET_UNAVAILABLE);
    throw error;
  }
}

/** Background settlement can defer an unavailable source. Explicit actors and
 * targets must still use the strict reader; operational failures propagate. */
export async function readOptionalGmTabletopSheet(
  ...args: Parameters<typeof readEligibleGmTabletopSheet>
) {
  try {
    return await readEligibleGmTabletopSheet(...args);
  } catch (error) {
    if (error instanceof TabletopError && error.status === 403 &&
        error.message === TABLETOP_GM_SHEET_UNAVAILABLE) return null;
    throw error;
  }
}

/**
 * Resolve only the active character recorded on the encounter. Both callers
 * must first authorize access to the table and confirm the caller is its GM.
 * Never derive the owner, sheet, or participation from the submitted action.
 */
export async function resolveTabletopGmActiveSheet(
  db: Firestore,
  transaction: Transaction,
  table: EncounterDocument,
  gmId: string,
  participantId: string | null | undefined,
  expectedVersion: number | undefined,
): Promise<string | null> {
  if (table.tabletop !== true || table.status !== "active" || !table.state.started || !table.session ||
      expectedVersion !== table.version || !participantId ||
      table.state.activeParticipantId !== participantId ||
      !Object.hasOwn(table.state.participants, participantId)) return null;

  const participant = table.state.participants[participantId];
  if (participant.kind === "object" || participant.npcCampaignId ||
      !isTabletopAccountDocumentId(participant.userId) ||
      !isTabletopAccountDocumentId(participant.characterId) ||
      participant.userId === gmId) return null;

  try {
    const gm = await assertEligibleTabletopAccount(db, transaction, gmId);
    if (!gm.administrator) return null;
    await readEligibleGmTabletopSheet(db, transaction, gmId, participant.userId, participant.characterId);
    return participantId;
  } catch (error) {
    if (error instanceof TabletopError && [400, 403, 404, 409].includes(error.status)) return null;
    throw error;
  }
}
