import { NextResponse } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebaseAdmin";
import {
  getAccountErasureCampaignBlock,
  hasRecentAccountAuthentication,
  type AccountErasurePreflightStatus,
} from "@/lib/account-erasure-preflight";

export const runtime = "nodejs";

const headers = { "Cache-Control": "no-store, private" };
const send = (body: unknown, status: number) =>
  NextResponse.json(body, { status, headers });

function assessment(status: AccountErasurePreflightStatus) {
  return send({ status, requestCreated: false }, 200);
}

export async function POST(request: Request) {
  // This endpoint accepts no user identifiers or requested mutations.
  if (request.body !== null || new URL(request.url).search !== "")
    return send({ status: "invalid-input" }, 400);

  const credential = request.headers.get("Authorization");
  if (!credential || !/^Bearer [^\s]+$/.test(credential))
    return send({ status: "unauthenticated" }, 401);

  let auth: ReturnType<typeof getAdminAuth>;
  try {
    auth = getAdminAuth();
  } catch {
    return send({ status: "unavailable" }, 503);
  }

  let identity: Awaited<ReturnType<typeof auth.verifyIdToken>>;
  try {
    identity = await auth.verifyIdToken(credential.slice(7), true);
  } catch {
    // Never return the raw provider error or token details.
    return send({ status: "unauthenticated" }, 401);
  }
  if (
    !hasRecentAccountAuthentication(
      identity.auth_time,
      Math.floor(Date.now() / 1000),
    )
  )
    return send({ status: "reauthentication-required" }, 401);

  try {
    const account = await auth.getUser(identity.uid);
    if (account.disabled) return send({ status: "unauthenticated" }, 401);
    if (identity.admin === true || account.customClaims?.admin === true)
      return assessment("blocked-privileged");

    const db = getAdminDb();
    const [profile, memberships, ownerships] = await Promise.all([
      db.collection("users").doc(identity.uid).get(),
      db
        .collection("campaigns")
        .where("memberUserIds", "array-contains", identity.uid)
        .limit(50)
        .get(),
      db
        .collection("campaigns")
        .where("ownerUserId", "==", identity.uid)
        .limit(50)
        .get(),
    ]);

    if (profile.data()?.isAdmin === true)
      return assessment("blocked-privileged");

    const campaigns = new Map(
      [...memberships.docs, ...ownerships.docs].map((doc) => {
        const data = doc.data();
        return [
          doc.id,
          { ownerUserId: data.ownerUserId, members: data.members },
        ] as const;
      }),
    );
    const blocked = getAccountErasureCampaignBlock(identity.uid, [
      ...campaigns.values(),
    ]);
    // This query is deliberately bounded and only a point-in-time check.
    // Absence of a known block does NOT imply authorization or queue a request.
    return assessment(blocked ?? "execution-unavailable");
  } catch {
    return send({ status: "unavailable" }, 503);
  }
}
