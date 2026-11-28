import { assertAccountNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { isShopId, readShopInput, readShopListing } from "@/lib/campaign-shop/contract";
import { campaignFromDocument, verifyCampaignRequest } from "../../campaign-api";

export const runtime = "nodejs";
type Context = { params: Promise<{ campaignId: string }> };
class CatalogError extends Error { constructor(readonly status: number, message: string) { super(message); } }

function checkAdmin(snapshot: FirebaseFirestore.DocumentSnapshot, uid: string) {
  if (!snapshot.exists) throw new CatalogError(404, "Campanha não encontrada.");
  if (!campaignFromDocument(snapshot.id, snapshot.data() ?? {}).members.some(
    (member) => member.userId === uid && member.role === "administrator",
  )) throw new CatalogError(403, "Somente o mestre pode publicar nesta loja.");
}

function errorResponse(error: unknown) {
  return NextResponse.json(
    { message: error instanceof CatalogError ? error.message : "Não foi possível acessar o catálogo." },
    { status: error instanceof CatalogError ? error.status : 500 },
  );
}

export async function GET(request: Request, { params }: Context) {
  const actor = await verifyCampaignRequest(request);
  if (!actor) return NextResponse.json({ message: "Autenticação necessária." }, { status: 401 });
  try {
    const { campaignId } = await params;
    if (!isShopId(campaignId)) throw new CatalogError(400, "Campanha inválida.");
    const campaign = getAdminDb().collection("campaigns").doc(campaignId);
    checkAdmin(await campaign.get(), actor.uid);
    const snapshot = await campaign.collection("shopListings").get();
    return NextResponse.json({ listings: snapshot.docs.map((item) => readShopListing(item.id, item.data())) });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request, { params }: Context) {
  const actor = await verifyCampaignRequest(request);
  if (!actor) return NextResponse.json({ message: "Autenticação necessária." }, { status: 401 });
  try {
    const { campaignId } = await params;
    if (!isShopId(campaignId)) throw new CatalogError(400, "Campanha inválida.");
    const raw = await request.json().catch(() => null);
    if (!raw || typeof raw !== "object" || Array.isArray(raw) ||
      Object.keys(raw).some((key) => !["id", "version", "listing"].includes(key))) {
      throw new CatalogError(400, "Informe uma operação de catálogo válida.");
    }
    const { id, version } = raw;
    if ((id !== undefined && !isShopId(id)) ||
      (id === undefined ? version !== undefined : !Number.isSafeInteger(version) || version < 1)) {
      throw new CatalogError(400, "Identificador ou versão inválidos.");
    }
    let input;
    try { input = readShopInput(raw.listing); }
    catch (error) { throw new CatalogError(400, error instanceof Error ? error.message : "Anúncio inválido."); }
    const db = getAdminDb();
    const campaign = db.collection("campaigns").doc(campaignId);
    const entries = campaign.collection("shopListings");
    const reference = id === undefined ? entries.doc() : entries.doc(id);
    const listing = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, actor.uid, transaction);
      checkAdmin(await transaction.get(campaign), actor.uid);
      if (id !== undefined) {
        const existing = await transaction.get(reference);
        if (!existing.exists || existing.data()?.version !== version) {
          throw new CatalogError(409, "O catálogo mudou. Atualize antes de salvar.");
        }
      }
      const nextVersion = id === undefined ? 1 : version + 1;
      if (!Number.isSafeInteger(nextVersion)) throw new CatalogError(409, "Versão esgotada.");
      transaction.set(reference, { ...input, version: nextVersion });
      return { ...input, id: reference.id, version: nextVersion };
    });
    return NextResponse.json({ listing });
  } catch (error) { return errorResponse(error); }
}
