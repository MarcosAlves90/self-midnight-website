/**
 * Table visibility is a product access rule, not a character, combat, or
 * Firestore role. Use the caller's resolved, current account role.
 */
export type TableAccessActor = Readonly<{
  uid: string;
  isAdministrator: boolean;
  isEligible: boolean;
}>;

export type TableAccessRecord = Readonly<{
  adminId: string;
  participantUserIds: readonly string[];
  hiddenFromOtherAdmins?: boolean;
}>;

export type TableAccess = "unavailable" | "player" | "gm" | "owner-gm";

export function resolveTableAccess(
  table: TableAccessRecord,
  actor: TableAccessActor | null,
): TableAccess {
  if (!actor?.uid || !actor.isEligible) return "unavailable";

  if (actor.isAdministrator) {
    if (table.adminId === actor.uid) return "owner-gm";
    // An old membership entry does not override the privacy boundary.
    return table.hiddenFromOtherAdmins === true ? "unavailable" : "gm";
  }

  return table.participantUserIds.includes(actor.uid) ? "player" : "unavailable";
}