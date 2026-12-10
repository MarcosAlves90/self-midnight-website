import { randomUUID } from "node:crypto";
import { ownedInventoryImageUrl, readInventoryItemMedia, readInventoryMediaBinding } from "./inventory-media-reference";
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

export async function finalizeMediaUpload(db: Database, uid: string, reservation: AccountMediaReservation, providerUrl?: string) {
  const inventoryUrl = reservation.scope === "inventory-item" ? ownedInventoryImageUrl(providerUrl, reservation.publicId) : undefined;
  if (reservation.scope === "inventory-item" && !inventoryUrl) throw new Error("Unusable inventory provider URL");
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
      ...(inventoryUrl
        ? { inventoryProtocol: 1, inventoryUrl, inventoryCleanupAfter: new Date(now + ABANDONED_UPLOAD_QUARANTINE_MS) }
        : {}),
    });
  });
}

export const ATTACHED_INVENTORY_RECHECK_MS = 7 * 24 * 60 * 60 * 1000;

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
      // Pre-protocol rows could have URL references outside the server-
      // controlled binding and must never be interpreted as collectable.
      if (record.inventoryProtocol !== 1) return;
      const binding = readInventoryMediaBinding(record.inventoryBinding);
      if (record.inventoryBinding !== undefined && (!binding || binding.userId !== uid)) return;
      if (binding) {
        const owner = db.collection("users").doc(binding.userId);
        const inventoryRef = owner.collection("inventoryItemMedia").doc(binding.characterId);
        const [sheet, inventory] = await Promise.all([
          tx.get(owner.collection("characters").doc(binding.characterId)), tx.get(inventoryRef),
        ]);
        const photos = readInventoryItemMedia(inventory.data()?.photos);
        if (photos[binding.itemId]?.publicId === publicId) {
          const assets = sheet.data()?.assets;
          const stillAttached = Array.isArray(assets) && assets.some((item) => item?.id === binding.itemId);
          if (stillAttached) {
            // Keep exact periodic checks for out-of-band whole-sheet deletions.
            if (dueAt !== undefined) tx.update(ref, { inventoryCleanupAfter: new Date(dueAt + ATTACHED_INVENTORY_RECHECK_MS) });
            return;
          }
          // A direct client cannot recreate this server-only row. Remove a
          // dangling binding atomically with claiming the provider deletion.
          delete photos[binding.itemId];
          if (Object.keys(photos).length > 0) tx.set(inventoryRef, { photos });
          else tx.delete(inventoryRef);
        }
      }
      // The attachment transaction reads and updates this same record,
      // requiring "ready". This claim and a new bind cannot both win.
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
