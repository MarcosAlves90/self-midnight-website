import type { Firestore, Transaction } from "firebase-admin/firestore";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { tabletopGmTurnVersionHeader } from "@/lib/tabletop-gm-turn-request";
import { TabletopError } from "@/services/repository/tabletop-roster";
import {
  assertEligibleTabletopAccount,
  isTabletopAccountDocumentId,
  readTabletopOwnedSheet,
} from "@/lib/tabletop-account-access";

export const TABLETOP_GM_SHEET_UNAVAILABLE = "As ações desta ficha não estão disponíveis.";

type HttpFailure = (status: number, message: string) => Error;
export function readGmTurnVersion(request: Request, failure: HttpFailure) {
  const raw = request.headers.get(tabletopGmTurnVersionHeader);
  if (raw === null) return undefined;
  const version = Number(raw);
  if (!Number.isSafeInteger(version) || version < 1 || String(version) !== raw)
    throw failure(400, "Versão da mesa inválida.");
  return version;
}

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

/** Perspective selection is separate from action authorization: it is allowed
 * outside combat but does not grant a turn, command, or ownership. */
export async function resolveGmTabletopSheetPerspective(
  db: Firestore,
  transaction: Transaction,
  table: EncounterDocument,
  gmId: string,
  participantId: string,
  expectedVersion: number,
): Promise<string | null> {
  if (table.tabletop !== true || table.status !== "active" || table.version !== expectedVersion ||
      !Object.hasOwn(table.state.participants, participantId)) return null;
  const participant = table.state.participants[participantId];
  if (!participant.position || participant.kind === "object" || participant.npcCampaignId ||
      !isTabletopAccountDocumentId(participant.userId) || !isTabletopAccountDocumentId(participant.characterId)) return null;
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

/** Resolve the authoritative owner and sheet for a placed character, not an
 * identity supplied by the client. The caller must first authorize the GM's
 * access to the table and choose the actor from the turn or pending action. */
export async function readGmTabletopParticipantSheet(
  db: Firestore,
  transaction: Transaction,
  table: EncounterDocument,
  gmId: string,
  participantId: string | null | undefined,
) {
  if (table.tabletop !== true || table.status !== "active" || !table.state.started || !table.session ||
      !participantId || !Object.hasOwn(table.state.participants, participantId) ||
      table.session.participants[participantId]?.kind !== "character") return null;
  const participant = table.state.participants[participantId];
  if (participant.kind === "object" || participant.npcCampaignId ||
      !isTabletopAccountDocumentId(participant.userId) || !isTabletopAccountDocumentId(participant.characterId)) return null;

  try {
    const gm = await assertEligibleTabletopAccount(db, transaction, gmId);
    if (!gm.administrator) return null;
    const sheet = await readEligibleGmTabletopSheet(db, transaction, gmId, participant.userId, participant.characterId);
    return { participantId, ownerId: participant.userId, sheet };
  } catch (error) {
    if (error instanceof TabletopError && [400, 403, 404, 409].includes(error.status)) return null;
    throw error;
  }
}

/** Explicit versioned authority for the current turn. Keep the real requester
 * for access checks and audit, and use ownerId only to identify the sheet. */
export async function authorizeGmActiveTurnSheet(
  db: Firestore, transaction: Transaction, table: EncounterDocument,
  gm: { uid: string; isAdministrator: boolean }, expectedVersion: number, failure: HttpFailure,
) {
  if (!gm.isAdministrator || !table.tabletop) throw failure(403, TABLETOP_GM_SHEET_UNAVAILABLE);
  if (table.version !== expectedVersion) throw failure(409, "A mesa mudou. Selecione a ficha novamente.");
  const scope = await readGmTabletopParticipantSheet(db, transaction, table, gm.uid, table.state.activeParticipantId);
  if (!scope || !table.session) throw failure(403, TABLETOP_GM_SHEET_UNAVAILABLE);
  return { ...scope, session: table.session };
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
  if (expectedVersion !== table.version || table.state.activeParticipantId !== participantId ||
      !participantId || table.state.participants[participantId]?.userId === gmId) return null;
  const resolved = await readGmTabletopParticipantSheet(db, transaction, table, gmId, participantId);
  return resolved?.participantId ?? null;
}
