import type { DocumentReference, Firestore } from "firebase-admin/firestore";

// Bound the atomic transition below Firestore's write limit. A larger case
// fails before touching rows or the provider role and requires operator review.
const MAX_ATOMIC_SUSPENSIONS = 400;

function stringIds(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((uid): uid is string => typeof uid === "string"))] : [];
}

/** Only grants made while the account is a regular player are proven. */
export function provenTabletopPlayerIds(data: Record<string, unknown>): string[] {
  const members = new Set(stringIds(data.participantUserIds));
  return stringIds(data.verifiedPlayerMemberIds).filter((uid) => members.has(uid));
}

interface Suspension {
  ref: DocumentReference;
  alreadyArchived: boolean;
}

/** Caller holds the account administrative fence (used for invites and clones). */
async function suspendUnverifiedMemberships(db: Firestore, uid: string): Promise<Suspension[]> {
  const query = db.collection("encounters").where("participantUserIds", "array-contains", uid);
  return db.runTransaction(async (transaction) => {
    const { docs } = await transaction.get(query);
    const pending = docs.flatMap((snapshot) => {
      const data = snapshot.data();
      return data.tabletop === true && !provenTabletopPlayerIds(data).includes(uid)
        ? [{ snapshot, data }]
        : [];
    });
    if (pending.length > MAX_ATOMIC_SUSPENSIONS)
      throw new Error("Não foi possível atualizar o cargo: há muitas mesas antigas para revisar de uma vez.");
    return pending.map(({ snapshot, data }) => {
      const archived = stringIds(data.suspendedLegacyPlayerMemberIds);
      transaction.update(snapshot.ref, {
        participantUserIds: stringIds(data.participantUserIds).filter((id) => id !== uid),
        suspendedLegacyPlayerMemberIds: [...new Set([...archived, uid])],
        version: Number(data.version ?? 1) + 1,
        updatedAt: new Date(),
      });
      return { ref: snapshot.ref, alreadyArchived: archived.includes(uid) };
    });
  });
}

async function restoreSuspendedMemberships(db: Firestore, uid: string, rows: readonly Suspension[]) {
  if (rows.length === 0) return;
  await db.runTransaction(async (transaction) => {
    const snapshots = await transaction.getAll(...rows.map(({ ref }) => ref));
    snapshots.forEach((snapshot, index) => {
      const data = snapshot.data();
      if (!data || data.tabletop !== true) return;
      const archived = stringIds(data.suspendedLegacyPlayerMemberIds);
      if (!archived.includes(uid)) return;
      transaction.update(snapshot.ref, {
        participantUserIds: [...new Set([...stringIds(data.participantUserIds), uid])],
        suspendedLegacyPlayerMemberIds: rows[index].alreadyArchived ? archived : archived.filter((id) => id !== uid),
        version: Number(data.version ?? 1) + 1,
        updatedAt: new Date(),
      });
    });
  });
}

/**
 * Older roster rows do not prove that an invitation was intended for an
 * ordinary player. Archive only ambiguous rows before dropping the role.
 * On a provider error, restore them only if the current admin claim is known
 * to be intact. Unknown outcomes fail closed and retain explicit re-add.
 */
export async function demoteTabletopAdministrator(
  db: Firestore,
  uid: string,
  applyRoleChange: () => Promise<void>,
  isStillAdministrator: () => Promise<boolean>,
): Promise<void> {
  const rows = await suspendUnverifiedMemberships(db, uid);
  try {
    await applyRoleChange();
  } catch (error) {
    try {
      // A transport failure can occur after Auth already applied the role.
      if (!(await isStillAdministrator())) return;
      await restoreSuspendedMemberships(db, uid, rows);
    } catch (recoveryError) {
      throw new Error("Não foi possível confirmar a alteração de cargo. As entradas antigas foram preservadas para revisão.", {
        cause: new AggregateError([error, recoveryError]),
      });
    }
    throw error;
  }
}
