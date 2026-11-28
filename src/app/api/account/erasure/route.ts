import { NextResponse } from "next/server";
import { acceptAccountErasure } from "@/lib/account-erasure-acceptance";
import { createAccountErasureInventory } from "@/lib/account-erasure-inventory";
import { hasRecentAccountAuthentication } from "@/lib/account-erasure-preflight";
import { accountErasureWorkerSecret } from "@/lib/account-erasure-write-guard";
import { isAccountErasureWorkerHealthy } from "@/lib/account-erasure-health";
import { cloudName, isCloudinaryConfigured } from "@/lib/cloudinary";
import { getAdminAuth, getAdminDb } from "@/lib/firebaseAdmin";

export const runtime = "nodejs";

function respond(status: string, code: number, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ status, ...extra }, {
    status: code, headers: { "Cache-Control": "no-store, private" },
  });
}

export async function GET() {
  if (!accountErasureWorkerSecret()) return respond("execution-unavailable", 200);
  try {
    return respond(await isAccountErasureWorkerHealthy(getAdminDb()) ? "available" : "execution-unavailable", 200);
  } catch {
    return respond("execution-unavailable", 200);
  }
}

export async function POST(request: Request) {
  // This route is off by default and never initiates direct destruction.
  if (!accountErasureWorkerSecret()) return respond("execution-unavailable", 503);
  if (new URL(request.url).search !== "") return respond("invalid-input", 400);
  const confirmation: unknown = await request.json().catch(() => null);
  if (
    !confirmation || typeof confirmation !== "object" ||
    Object.keys(confirmation).length !== 1 || !("confirmation" in confirmation) ||
    confirmation.confirmation !== "EXCLUIR"
  ) return respond("invalid-input", 400);

  const credential = request.headers.get("Authorization");
  if (!credential || !/^Bearer [^\s]+$/.test(credential)) return respond("unauthenticated", 401);
  let auth: ReturnType<typeof getAdminAuth>;
  try { auth = getAdminAuth(); }
  catch { return respond("execution-unavailable", 503); }
  let identity: Awaited<ReturnType<typeof auth.verifyIdToken>>;
  try { identity = await auth.verifyIdToken(credential.slice(7), true); }
  catch { return respond("unauthenticated", 401); }
  if (!hasRecentAccountAuthentication(identity.auth_time, Math.floor(Date.now() / 1000)))
    return respond("reauthentication-required", 401);
  try {
    const account = await auth.getUser(identity.uid);
    if (account.disabled) return respond("unauthenticated", 401);
    if (identity.admin === true || account.customClaims?.admin === true)
      return respond("blocked-privileged", 409);
    const db = getAdminDb();
    if (!await isAccountErasureWorkerHealthy(db)) return respond("execution-unavailable", 503);
    const result = await acceptAccountErasure(db, identity.uid,
      createAccountErasureInventory(db, cloudName, account.email, isCloudinaryConfigured));
    if (result.status !== "accepted") return respond(result.status, 409);
    return respond("accepted", 202, { receipt: result.jobId, alreadyAccepted: result.alreadyAccepted });
  } catch {
    return respond("execution-unavailable", 503);
  }
}
