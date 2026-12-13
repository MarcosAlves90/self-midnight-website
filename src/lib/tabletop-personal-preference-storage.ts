import type { Firestore } from "firebase-admin/firestore";

export const TABLETOP_PERSONAL_PREFERENCES = "privateTabletopPreferences";

export function tabletopPersonalPreference(db: Firestore, uid: string) {
  return db.collection(TABLETOP_PERSONAL_PREFERENCES).doc(uid);
}
