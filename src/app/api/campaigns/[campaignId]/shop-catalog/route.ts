import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { isShopId, readShopListing, shopUnit } from "@/lib/campaign-shop/contract";
import { campaignFromDocument, verifyCampaignRequest } from "../../campaign-api";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ campaignId: string }> }) {
  const actor = await verifyCampaignRequest(request);
  if (!actor) return NextResponse.json({ message: "Autenticação necessária." }, { status: 401 });
  const { campaignId } = await params;
  if (!isShopId(campaignId)) return NextResponse.json({ message: "Campanha inválida." }, { status: 400 });
  try {
    const campaign = getAdminDb().collection("campaigns").doc(campaignId);
    const current = await campaign.get();
    if (!current.exists) return NextResponse.json({ message: "Campanha não encontrada." }, { status: 404 });
    if (!campaignFromDocument(current.id, current.data() ?? {}).members.some(({ userId }) => userId === actor.uid)) {
      return NextResponse.json({ message: "Esta loja só é visível aos integrantes da campanha." }, { status: 403 });
    }
    const published = await campaign.collection("shopListings").where("published", "==", true).get();
    const listings = published.docs.map((item) => readShopListing(item.id, item.data())).filter((item) => item.published)
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR") || a.id.localeCompare(b.id));
    return NextResponse.json({ listings, unit: shopUnit });
  } catch {
    return NextResponse.json({ message: "Não foi possível carregar a loja." }, { status: 500 });
  }
}
