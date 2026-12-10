import type { EncounterDocument } from "@/services/repository/encounter-repo";

/** Snapshots own membership. A late snapshot for a retained table cannot undo
 * a newer authoritative server response that was already rendered locally. */
export function reconcileTabletopSnapshot(
  current: EncounterDocument[],
  snapshot: readonly EncounterDocument[],
): EncounterDocument[] {
  const previous = new Map(current.map((table) => [table.id, table]));
  return snapshot.filter((table) => table.tabletop === true).map((table) => {
    const committed = previous.get(table.id);
    return committed && committed.version > table.version ? committed : table;
  });
}

/** Do not extend visibility from a late response after the table disappears. */
export function acceptTabletopCommit(
  current: EncounterDocument[],
  committed: EncounterDocument,
): EncounterDocument[] {
  if (!current.some((table) => table.id === committed.id && committed.version > table.version)) return current;
  return current.map((table) => table.id === committed.id ? committed : table);
}
