import type { Firestore } from "firebase-admin/firestore";
import {
  ACCOUNT_ERASURE_LOCKS_COLLECTION,
  getAccountMediaKey,
  matchOwnedAccountMedia,
  OWNED_MEDIA_COLLECTION,
  reserveAccountMedia,
  type AccountMediaReservation,
  type AccountMediaScope,
} from "./account-erasure-media";

export class AccountMediaLockedError extends Error {}
type Database = Pick<Firestore, "collection" | "runTransaction">;

function lockRef(db: Database, uid: string) {
  return db.collection(ACCOUNT_ERASURE_LOCKS_COLLECTION).doc(uid);
}

/** Writes the server's ownership attestation before touching external storage. */
export async function reserveMediaUpload(
  db: Database,
  uid: string,
  scope: AccountMediaScope,
): Promise<AccountMediaReservation> {
  const reservation = reserveAccountMedia(scope);
  const ref = db.collection(OWNED_MEDIA_COLLECTION).doc(reservation.assetKey);
  await db.runTransaction(async (tx) => {
    if ((await tx.get(lockRef(db, uid))).exists) {
      throw new AccountMediaLockedError("Account media changes are locked");
    }
    tx.create(ref, {
      ...reservation,
      uid,
      state: "uploading",
      updatedAt: new Date(),
    });
  });
  return reservation;
}

export async function finalizeMediaUpload(db: Database, uid: string, reservation: AccountMediaReservation) {
  const assetKey = getAccountMediaKey(reservation.publicId);
  if (!assetKey || assetKey !== reservation.assetKey) throw new Error("Invalid media reservation");
  const ref = db.collection(OWNED_MEDIA_COLLECTION).doc(assetKey);
  await db.runTransaction(async (tx) => {
    const record = (await tx.get(ref)).data();
    if (
      record?.uid !== uid || record.state !== "uploading" ||
      matchOwnedAccountMedia(reservation.publicId, record) !== reservation.scope
    ) throw new Error("Media ownership changed before registration");
    tx.update(ref, { state: "ready", updatedAt: new Date() });
  });
}

/** A URL or public ID by itself never authorizes an image deletion. */
export async function claimMediaDeletion(db: Database, uid: string, publicId: string) {
  const assetKey = getAccountMediaKey(publicId);
  if (!assetKey) return undefined;
  const ref = db.collection(OWNED_MEDIA_COLLECTION).doc(assetKey);
  return db.runTransaction(async (tx) => {
    const [lock, snapshot] = await Promise.all([tx.get(lockRef(db, uid)), tx.get(ref)]);
    if (lock.exists) throw new AccountMediaLockedError("Account media changes are locked");
    const record = snapshot.data();
    const scope = matchOwnedAccountMedia(publicId, record);
    if (
      !scope || !record || record.uid !== uid ||
      (record.state !== "ready" && record.state !== "deleting")
    ) return undefined;
    if (record.state !== "deleting") tx.update(ref, { state: "deleting", updatedAt: new Date() });
    return { ref, scope };
  });
}
