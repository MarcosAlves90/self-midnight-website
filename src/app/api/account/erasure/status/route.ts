import { NextResponse } from "next/server";
import { isAccountErasureJobId } from "@/lib/account-erasure-acceptance";
import { ACCOUNT_ERASURE_JOBS_COLLECTION } from "@/lib/account-erasure-lease-store";
import { accountErasureWorkerSecret } from "@/lib/account-erasure-write-guard";
import { getAdminDb } from "@/lib/firebaseAdmin";

export const runtime = "nodejs";

function respond(status: string, code: number) {
  return NextResponse.json({ status }, { status: code, headers: { "Cache-Control": "no-store, private" } });
}

/** A random receipt returns only status, including after Auth no longer exists. */
export async function POST(request: Request) {
  if (!accountErasureWorkerSecret()) return respond("unavailable", 503);
  if (new URL(request.url).search !== "") return respond("unknown", 400);
  const payload: unknown = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object" ||
    Object.keys(payload).length !== 1 || !("receipt" in payload) ||
    !isAccountErasureJobId(payload.receipt)) return respond("unknown", 400);
  try {
    const snapshot = await getAdminDb().collection(ACCOUNT_ERASURE_JOBS_COLLECTION).doc(payload.receipt).get();
    const row = snapshot.data();
    if (!row) return respond("unknown", 404);
    if (row.phase === "auth-deleted") {
      if (typeof row.expiresAt?.toMillis !== "function" || row.expiresAt.toMillis() <= Date.now())
        return respond("unknown", 404);
      return respond("complete", 200);
    }
    return respond("processing", 200);
  } catch {
    return respond("unavailable", 503);
  }
}
