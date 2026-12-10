import { randomUUID } from "node:crypto";
import { Timestamp, type Firestore } from "firebase-admin/firestore";
import {
  ACCOUNT_ERASURE_LOCKS_COLLECTION,
  getAccountMediaKey,
  matchOwnedAccountMedia,
  OWNED_MEDIA_COLLECTION,
  OWNED_MEDIA_PREFIX,
  reserveAccountMedia,
  type AccountMediaReservation,
  type AccountMediaScope,
} from "./account-erasure-media";

export class AccountMediaLockedError extends Error {}
type Database = Pick<Firestore, "collection" | "collectionGroup" | "runTransaction">;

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
      record?.uid !== uid || record.state !== "uploading" || record.reconcileToken != null ||
      matchOwnedAccountMedia(reservation.publicId, record) !== reservation.scope
    ) throw new Error("Media ownership changed before registration");
    const now = Date.now();
    tx.update(ref, {
      state: "ready", updatedAt: new Date(now),
      ...(reservation.scope === "inventory-item"
        ? { inventoryCleanupAfter: new Date(now + ABANDONED_UPLOAD_QUARANTINE_MS) }
        : {}),
    });
  });
}

const inventoryReferenceScanLimit = 500;

export function inventoryMediaIsReferenced(data: Record<string, unknown>, publicId: string) {
  const assets = Array.isArray(data.assets) ? data.assets : [];
  return assets.some((asset: unknown) => {
    if (!asset || typeof asset !== "object") return false;
    const item = asset as Record<string, unknown>;
    if (item.imageMediaId === publicId) return true;
    if (typeof item.imageUrl !== "string") return false;
    try {
      const path = decodeURIComponent(new URL(item.imageUrl).pathname);
      const occurrence = path.indexOf("/" + publicId);
      if (occurrence < 0) return false;
      const suffix = path.slice(occurrence + publicId.length + 1);
      return suffix === "" || suffix.startsWith(".");
    } catch {
      return false;
    }
  });
}

/** A URL or public ID by itself never authorizes an image deletion. */
export async function claimMediaDeletion(
  db: Database, uid: string, publicId: string, expectedScope?: AccountMediaScope, dueAt?: number,
) {
  const assetKey = getAccountMediaKey(publicId);
  if (!assetKey) return undefined;
  const ref = db.collection(OWNED_MEDIA_COLLECTION).doc(assetKey);
  return db.runTransaction(async (tx) => {
    const [lock, snapshot] = await Promise.all([tx.get(lockRef(db, uid)), tx.get(ref)]);
    if (lock.exists) throw new AccountMediaLockedError("Account media changes are locked");
    const record = snapshot.data();
    const scope = matchOwnedAccountMedia(publicId, record);
    if (
      !scope || !record || record.uid !== uid || (expectedScope && scope !== expectedScope) ||
      (record.state !== "ready" && record.state !== "deleting")
    ) return undefined;
    if (dueAt !== undefined && (scope !== "inventory-item" || !(timestampMillis(record.inventoryCleanupAfter) <= dueAt))) return;
    if (scope === "inventory-item") {
      // Imported packs or copied sheets can still point at this image. Only
      // read inventory fields, and fail closed if the bounded scan cannot
      // establish absence. Read and claim occur in the same transaction.
      const characters = await tx.get(db.collectionGroup("characters").select("assets").limit(inventoryReferenceScanLimit + 1));
      if (characters.size > inventoryReferenceScanLimit) {
        if (dueAt !== undefined) tx.update(ref, { inventoryCleanupAfter: new Date(dueAt + ABANDONED_UPLOAD_QUARANTINE_MS) });
        return;
      }
      if (characters.docs.some((character) => inventoryMediaIsReferenced(character.data(), publicId))) {
        // A successfully attached image no longer needs the upload-abandonment
        // sweep. A subsequent edit/removal requests a fresh reference check.
        if (dueAt !== undefined) tx.update(ref, { inventoryCleanupAfter: null });
        return;
      }
      const now = dueAt ?? Date.now();
      tx.update(ref, { state: "deleting", updatedAt: new Date(now),
        inventoryCleanupAfter: new Date(now + ABANDONED_UPLOAD_QUARANTINE_MS) });
      return { ref, scope };
    }
    if (record.state !== "deleting") tx.update(ref, { state: "deleting", updatedAt: new Date() });
    return { ref, scope };
  });
}


// The application sends only synchronous, size-bounded image uploads. An
// abandoned request remains fenced for a generous quarantine after the app
// request timeout; no process starts another upload with the same public ID.
export const ABANDONED_UPLOAD_QUARANTINE_MS = 2 * 60 * 60 * 1000;

function timestampMillis(value: unknown): number {
  return value instanceof Date ? value.getTime() :
    value instanceof Timestamp ? value.toMillis() : Number.NaN;
}

/** Preserve uncertainty if the provider claims a different identity.
 * Do not treat the returned ID as an ownership proof or a delete target. */
export async function quarantineMediaUploadIdentity(
  db: Database, uid: string, reservation: AccountMediaReservation,
) {
  const key = getAccountMediaKey(reservation.publicId);
  if (key !== reservation.assetKey) throw new Error("Invalid media reservation");
  const ref = db.collection(OWNED_MEDIA_COLLECTION).doc(key);
  await db.runTransaction(async (tx) => {
    const record = (await tx.get(ref)).data();
    if (record?.uid !== uid || record.state !== "uploading" || record.reconcileToken != null ||
        matchOwnedAccountMedia(reservation.publicId, record) !== reservation.scope) {
      throw new Error("Media ownership changed before quarantine");
    }
    tx.update(ref, { state: "upload-identity-unverified", updatedAt: new Date() });
  });
}

/** Use only on a document selected by the trusted worker. No caller can
 * pass a public ID. Never release the ledger before the provider confirms
 * deletion or absence of the exact server-reserved image. */
export async function reconcileAbandonedMediaUpload(
  db: Database, assetKey: string, deleteReservedImage: (publicId: string) => Promise<unknown>,
  now = Date.now(),
): Promise<boolean> {
  if (getAccountMediaKey(OWNED_MEDIA_PREFIX + assetKey) !== assetKey) return false;
  const ref = db.collection(OWNED_MEDIA_COLLECTION).doc(assetKey);
  const token = randomUUID();
  const publicId = await db.runTransaction(async (tx): Promise<string | undefined> => {
    const record = (await tx.get(ref)).data();
    if (!record || record.state !== "uploading" || record.assetKey !== assetKey ||
        typeof record.uid !== "string" || !record.uid ||
        typeof record.publicId !== "string" ||
        !matchOwnedAccountMedia(record.publicId, record) ||
        !(timestampMillis(record.updatedAt) <= now - ABANDONED_UPLOAD_QUARANTINE_MS)) {
      return;
    }
    // Atomically fence normal finalization and parallel worker attempts.
    // If this worker crashes the timestamp delays reclaim; no data is lost.
    tx.update(ref, { reconcileToken: token, updatedAt: new Date(now) });
    return record.publicId;
  });
  if (!publicId) return false;
  await deleteReservedImage(publicId);
  return db.runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data();
    if (current?.state !== "uploading" || current.reconcileToken !== token ||
        !matchOwnedAccountMedia(publicId, current)) return false;
    tx.delete(ref);
    return true;
  });
}

/** Internal worker only: recheck a trusted, due inventory record which may
 * have been abandoned after upload or retained after a provider timeout. */
export async function reconcileInventoryMedia(
  db: Database, assetKey: string, deleteReservedImage: (publicId: string) => Promise<unknown>,
  now = Date.now(),
): Promise<boolean> {
  const publicId = OWNED_MEDIA_PREFIX + assetKey;
  if (getAccountMediaKey(publicId) !== assetKey) return false;
  const record = (await db.collection(OWNED_MEDIA_COLLECTION).doc(assetKey).get()).data();
  if (typeof record?.uid !== "string" || !record.uid) return false;
  const claimed = await claimMediaDeletion(db, record.uid, publicId, "inventory-item", now);
  if (!claimed) return false;
  await deleteReservedImage(publicId);
  await claimed.ref.delete();
  return true;
}
