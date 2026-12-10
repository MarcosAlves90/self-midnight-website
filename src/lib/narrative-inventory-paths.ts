import type { Firestore } from "firebase-admin/firestore";

/** The existing archive namespace is denied even to site-admin clients. */
export function narrativeInventoryOwner(db: Firestore, uid: string) {
  return db.collection("encounterArchives").doc("narrative-inventory").collection("owners").doc(uid);
}
