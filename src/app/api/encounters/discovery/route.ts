import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { assertEligibleTabletopAccount } from "@/lib/tabletop-account-access";
import { TabletopError } from "@/services/repository/tabletop-roster";
import { discoverTableIds } from "../table-discovery";
import { verifyRequest } from "../[encounterId]/encounter-route-support";

export const runtime = "nodejs";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const identity = await verifyRequest(request);
  if (!identity) return NextResponse.json({ message: "Conta indisponível." }, { status: 401, headers });

  try {
    const db = getAdminDb();
    const tableIds = await db.runTransaction(async transaction => {
      const account = await assertEligibleTabletopAccount(db, transaction, identity.uid, true);
      return discoverTableIds(db, transaction, {
        uid: account.userId,
        isAdministrator: account.administrator,
        isEligible: true,
      });
    }, { readOnly: true });
    return NextResponse.json({ tableIds }, { headers });
  } catch (cause) {
    if (cause instanceof TabletopError) {
      return NextResponse.json({ message: "Conta indisponível." }, { status: 403, headers });
    }
    console.error("[Table Discovery] Listing unavailable", cause);
    return NextResponse.json({ message: "Não foi possível listar as mesas." }, { status: 500, headers });
  }
}