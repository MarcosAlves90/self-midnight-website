import type { Firestore, Transaction } from "firebase-admin/firestore";
import { resolveTableAccess, type TableAccessActor } from "@/modules/encounter-state/domain/table-access";

type DiscoveryRecord = Readonly<{
  id: string;
  adminId?: unknown;
  participantUserIds?: unknown;
  tabletop?: unknown;
  hiddenFromOtherAdmins?: unknown;
  status?: unknown;
}>;

/** Project only identifiers from an already scoped server-side discovery query. */
export function visibleTableIds(
  records: readonly DiscoveryRecord[],
  actor: TableAccessActor,
): string[] {
  return [...new Set(records.flatMap((record) => {
    if (record.status === "ended") return [];
    const adminId = typeof record.adminId === "string" ? record.adminId : "";
    const participantUserIds = Array.isArray(record.participantUserIds)
      ? record.participantUserIds.filter((value): value is string => typeof value === "string")
      : [];
    if (record.tabletop !== true) {
      // Preserve prior legacy discovery: membership or an eligible owner admin.
      return actor.isEligible && (participantUserIds.includes(actor.uid)
        || (actor.isAdministrator && actor.uid === adminId)) ? [record.id] : [];
    }
    return resolveTableAccess({
      adminId,
      participantUserIds,
      hiddenFromOtherAdmins: record.hiddenFromOtherAdmins === true,
    }, actor) === "unavailable" ? [] : [record.id];
  }))].sort();
}

/** The browser never receives the broad admin discovery result. */
export async function discoverTableIds(
  db: Firestore,
  transaction: Transaction,
  actor: TableAccessActor,
): Promise<string[]> {
  if (!actor.isEligible) return [];
  const encounters = db.collection("encounters");
  const projection = ["adminId", "participantUserIds", "tabletop", "hiddenFromOtherAdmins", "status"];
  const queries = [
    encounters.where("participantUserIds", "array-contains", actor.uid),
    ...(actor.isAdministrator ? [
      encounters.where("tabletop", "==", true),
      encounters.where("adminId", "==", actor.uid),
    ] : []),
  ];
  const snapshots = await Promise.all(queries.map(query => transaction.get(query.select(...projection))));
  return visibleTableIds(snapshots.flatMap(snapshot =>
    snapshot.docs.map(document => ({ ...document.data(), id: document.id }))), actor);
}