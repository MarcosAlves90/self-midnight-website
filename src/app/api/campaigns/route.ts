import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { createCampaign } from "@/modules/campaigns";
import {
  campaignFromDocument,
  campaignDocument,
  publicCampaign,
  requestObject,
  requiredString,
  verifyCampaignRequest,
} from "./campaign-api";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const actor = await verifyCampaignRequest(request);
  if (!actor) {
    return NextResponse.json(
      { message: "Autenticação necessária." },
      { status: 401 },
    );
  }
  try {
    const db = getAdminDb();
    const snapshot = await db
      .collection("campaigns")
      .where("memberUserIds", "array-contains", actor.uid)
      .get();
    const campaigns = snapshot.docs
      .map((document) => campaignFromDocument(document.id, document.data()))
      .map(publicCampaign)
      .sort(
        (left, right) => right.updatedAt.getTime() - left.updatedAt.getTime(),
      );
    return NextResponse.json({ campaigns });
  } catch (cause) {
    console.error("[CampaignAPI] list failed", cause);
    return NextResponse.json(
      { message: "Não foi possível consultar suas campanhas." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const actor = await verifyCampaignRequest(request);
  if (!actor) {
    return NextResponse.json(
      { message: "Autenticação necessária." },
      { status: 401 },
    );
  }
  try {
    const body = await requestObject(request);
    const name = requiredString(body.name, "O nome da campanha");
    const db = getAdminDb();
    const reference = db.collection("campaigns").doc();
    const campaign = createCampaign({
      id: reference.id,
      name,
      ownerUserId: actor.uid,
    });
    await reference.create(campaignDocument(campaign));
    return NextResponse.json(
      { campaign: publicCampaign(campaign), vehicles: [] },
      { status: 201 },
    );
  } catch (cause) {
    const message =
      cause instanceof Error ? cause.message : "Solicitação inválida.";
    return NextResponse.json({ message }, { status: 400 });
  }
}
