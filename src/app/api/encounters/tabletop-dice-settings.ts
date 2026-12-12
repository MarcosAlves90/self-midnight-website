import type { DocumentReference, Firestore, Transaction } from "firebase-admin/firestore";
import { assertEligibleTabletopAccount, isTabletopAccountDocumentId } from "@/lib/tabletop-account-access";
import { TabletopError } from "@/services/repository/tabletop-roster";
import { assertTableAccess } from "./private-table-access";
import { EncounterRouteHttpError } from "./[encounterId]/encounter-route-support";

export const diceUnavailable = () => new EncounterRouteHttpError(404, "Mesa indisponível.");

export async function readDiceTableAccess(
  db: Firestore, tx: Transaction, table: DocumentReference,
  actor: { uid: string; isAdministrator: boolean },
) {
  const snapshot = await tx.get(table);
  const raw = snapshot.data();
  if (raw?.tabletop !== true || raw.status !== "active") throw diceUnavailable();
  const roster = Array.isArray(raw.participantUserIds)
    ? [...new Set<unknown>(raw.participantUserIds)].filter(isTabletopAccountDocumentId).slice(0, 64)
    : [];
  if (!actor.isAdministrator && !roster.includes(actor.uid)) throw diceUnavailable();
  try {
    const account = await assertEligibleTabletopAccount(db, tx, actor.uid, true);
    if (account.administrator !== actor.isAdministrator) throw diceUnavailable();
    await assertTableAccess(db, tx, raw, actor, diceUnavailable, actor.isAdministrator);
  } catch (error) {
    if (error instanceof TabletopError) throw diceUnavailable();
    throw error;
  }
  return { raw, roster, canManage: actor.isAdministrator, readTime: snapshot.readTime };
}
