import type { DocumentReference, Firestore } from "firebase-admin/firestore";

export const DICE_VIEWER_PREFS = "privateTabletopDicePreferences";
export const TABLE_DICE_SETTINGS = "diceSettings";
export const diceViewerPreference = (db: Firestore, uid: string) =>
  db.collection(DICE_VIEWER_PREFS).doc(uid);
export const diceTablePreference = (table: DocumentReference, uid: string) =>
  table.collection(TABLE_DICE_SETTINGS).doc(uid);
