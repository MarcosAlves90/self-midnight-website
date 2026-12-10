import type { Firestore } from "firebase-admin/firestore";

function stringIds(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((uid): uid is string => typeof uid === "string"))] : [];
}

/** Only grants made while the account is a regular player are proven. */
export function provenTabletopPlayerIds(data: Record<string, unknown>): string[] {
  const members = new Set(stringIds(data.participantUserIds));
  return stringIds(data.verifiedPlayerMemberIds).filter((uid) => members.has(uid));
}

/**
 * Older roster rows don't record whether the account was a player when
 * admitted. Leave those rows alone until the supported admin-demotion
 * workflow; archive an ambiguous row before it could become player access.
 * Caller holds the account administrative fence (used for invites and clones).
 */
export async function suspendUnverifiedTabletopMemberships(db: Firestore, uid: string): Promise<void> {
  const tables = await db.collection("encounters").where("participantUserIds", "array-contains", uid).get();
  for (const candidate of tables.docs) {
    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(candidate.ref);
      const data = snapshot.data();
      if (!data || data.tabletop !== true || !stringIds(data.participantUserIds).includes(uid) ||
          provenTabletopPlayerIds(data).includes(uid)) return;
      transaction.update(candidate.ref, {
        participantUserIds: stringIds(data.participantUserIds).filter((id) => id !== uid),
        suspendedLegacyPlayerMemberIds: [...new Set([...stringIds(data.suspendedLegacyPlayerMemberIds), uid])],
        version: Number(data.version ?? 1) + 1,
        updatedAt: new Date(),
      });
    });
  }
}
