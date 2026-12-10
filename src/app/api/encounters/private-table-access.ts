import type { Firestore, Transaction } from "firebase-admin/firestore";
import { resolveTableAccess, type TableAccess } from "@/modules/encounter-state/domain/table-access";
import { assertEligibleTabletopAccount } from "@/lib/tabletop-account-access";
import { TabletopError } from "@/services/repository/tabletop-roster";

/** Null means this is not a private tabletop, so preserve its existing policy. */
export async function readPrivateTableAccess(
  db: Firestore,
  transaction: Transaction,
  table: FirebaseFirestore.DocumentData | undefined,
  uid: string,
): Promise<TableAccess | null> {
  if (table?.tabletop !== true || table.hiddenFromOtherAdmins !== true) return null;

  try {
    const account = await assertEligibleTabletopAccount(db, transaction, uid, true);
    return resolveTableAccess({
      adminId: typeof table.adminId === "string" ? table.adminId : "",
      participantUserIds: Array.isArray(table.participantUserIds)
        ? table.participantUserIds.filter((value: unknown): value is string => typeof value === "string")
        : [],
      hiddenFromOtherAdmins: true,
    }, { uid, isAdministrator: account.administrator, isEligible: true });
  } catch (error) {
    if (error instanceof TabletopError) return "unavailable";
    throw error;
  }
}
type RequestTableActor = { uid: string; isAdministrator?: boolean };

export async function allowsTableAccess(
  db: Firestore,
  transaction: Transaction | undefined,
  table: FirebaseFirestore.DocumentData | undefined,
  actor: RequestTableActor,
  requireOwner = false,
): Promise<boolean> {
  if (table?.tabletop !== true) return true;
  if (table.hiddenFromOtherAdmins !== true) {
    if (process.env.MIDNIGHT_PRIVATE_TABLES_ENABLED !== "true") return true;
    if (Array.isArray(table.participantUserIds) && table.participantUserIds.includes(actor.uid)) return true;
    if (actor.isAdministrator !== undefined) return actor.isAdministrator;
    const resolve = async (tx: Transaction) => {
      try {
        return (await assertEligibleTabletopAccount(db, tx, actor.uid)).administrator;
      } catch (error) {
        if (error instanceof TabletopError) return false;
        throw error;
      }
    };
    return transaction ? resolve(transaction) : db.runTransaction(resolve, { readOnly: true });
  }
  const resolve = (tx: Transaction) => readPrivateTableAccess(db, tx, table, actor.uid);
  const access = transaction ? await resolve(transaction) : await db.runTransaction(resolve, { readOnly: true });
  if (access === "unavailable" || access === null) return false;
  const isOwner = access === "owner-gm";
  // Existing downstream rules use the request role. If that role disagrees
  // with the current account, deny rather than evaluating stale privileges.
  return (!requireOwner || isOwner) &&
    (actor.isAdministrator === undefined || isOwner === actor.isAdministrator);
}

/** Apply before projecting the snapshot or executing any table-scoped operation. */
export async function assertTableAccess(
  db: Firestore,
  transaction: Transaction | undefined,
  table: FirebaseFirestore.DocumentData | undefined,
  actor: RequestTableActor,
  unavailable: () => Error,
  requireOwner = false,
): Promise<void> {
  if (!await allowsTableAccess(db, transaction, table, actor, requireOwner)) throw unavailable();
}
