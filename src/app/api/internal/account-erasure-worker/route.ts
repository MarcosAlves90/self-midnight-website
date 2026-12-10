import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { accountErasureWorkerSecret } from "@/lib/account-erasure-write-guard";
import { ACCOUNT_ERASURE_JOBS_COLLECTION } from "@/lib/account-erasure-lease-store";
import { ABANDONED_UPLOAD_QUARANTINE_MS, reconcileAbandonedMediaUpload, reconcileInventoryMedia } from "@/lib/account-erasure-media-store";
import { ACCOUNT_ERASURE_LOCKS_COLLECTION, OWNED_MEDIA_COLLECTION } from "@/lib/account-erasure-media";
import { runAccountErasureJob } from "@/lib/account-erasure-worker";
import { accountErasureHealthRef } from "@/lib/account-erasure-health";
import { getAdminAuth, getAdminDb } from "@/lib/firebaseAdmin";
import { deleteImage } from "@/lib/cloudinary.server";
import { cloudName } from "@/lib/cloudinary";

export const runtime = "nodejs";
export const maxDuration = 60;

function authorized(request: Request) {
  const expected = accountErasureWorkerSecret();
  const actual = request.headers.get("Authorization");
  if (!expected || !actual) return false;
  const a = Buffer.from(actual);
  const b = Buffer.from("Bearer " + expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  if (!authorized(request)) return new NextResponse(null, { status: 404 });
  if (request.body !== null || new URL(request.url).search !== "")
    return new NextResponse(null, { status: 400 });
  try {
    const db = getAdminDb();
    const auth = getAdminAuth();
    const jobs = db.collection(ACCOUNT_ERASURE_JOBS_COLLECTION);
    const locks = db.collection(ACCOUNT_ERASURE_LOCKS_COLLECTION);
    const mediaSweep = (async () => {
      const abandoned = await db.collection(OWNED_MEDIA_COLLECTION)
        .where("state", "==", "uploading")
        .where("updatedAt", "<=", new Date(Date.now() - ABANDONED_UPLOAD_QUARANTINE_MS))
        .orderBy("updatedAt").limit(4).get();
      const media = await Promise.allSettled(abandoned.docs.map((doc) =>
        reconcileAbandonedMediaUpload(db, doc.id, deleteImage)));
      return { uploadsReconciled: media.filter((entry) => entry.status === "fulfilled" && entry.value).length,
        uploadReconciliationUnavailable: media.some((entry) => entry.status === "rejected") };
    })().catch(() => ({ uploadsReconciled: 0, uploadReconciliationUnavailable: true }));
    const inventorySweep = (async () => {
      const due = await db.collection(OWNED_MEDIA_COLLECTION)
        .where("inventoryCleanupAfter", "<=", new Date())
        .orderBy("inventoryCleanupAfter").limit(4).get();
      const media = await Promise.allSettled(due.docs.map((doc) =>
        reconcileInventoryMedia(db, doc.id, deleteImage)));
      return { inventoryMediaReconciled: media.filter((entry) => entry.status === "fulfilled" && entry.value).length,
        inventoryMediaReconciliationUnavailable: media.some((entry) => entry.status === "rejected") };
    })().catch(() => ({ inventoryMediaReconciled: 0, inventoryMediaReconciliationUnavailable: true }));
    // A media index or provider incident must not stop draining accepted jobs.
    const batch = await jobs.where("nextAttemptAt", "<=", new Date()).orderBy("nextAttemptAt").limit(4).get();
    const results = await Promise.allSettled(batch.docs.map((doc) => runAccountErasureJob(doc.id, {
      db, auth, deleteOwnedImage: deleteImage, cloudName,
    })));
    const [expiredReceipts, expiredLocks] = await Promise.all([
      jobs.where("expiresAt", "<=", new Date()).limit(30).get(),
      locks.where("expiresAt", "<=", new Date()).limit(30).get(),
    ]);
    const expired = [...expiredReceipts.docs, ...expiredLocks.docs];
    if (expired.length > 0) {
      const cleanup = db.batch();
      for (const doc of expired) cleanup.delete(doc.ref);
      await cleanup.commit();
    }
    await accountErasureHealthRef(db).set({ checkedAt: new Date() });
    const completed = results.filter((entry) => entry.status === "fulfilled" && entry.value.status === "complete").length;
    return NextResponse.json({ attempted: batch.size, completed, ...await mediaSweep, ...await inventorySweep }, { headers: { "Cache-Control": "no-store, private" } });
  } catch {
    return new NextResponse(null, { status: 503 });
  }
}
