import type { Firestore } from "firebase-admin/firestore";

export const PRIVATE_TABLE_ACCOUNT_ROLES = "privateTableAccountRoles";

export function privateTableAccountRole(db: Pick<Firestore, "collection">, uid: string) {
  return db.collection(PRIVATE_TABLE_ACCOUNT_ROLES).doc(uid);
}

export function privateTableAccountIsBlocked(role?: FirebaseFirestore.DocumentData): boolean {
  return role?.blocked === true || role?.disabled === true || role?.deletionPending === true || role?.deleted === true;
}
