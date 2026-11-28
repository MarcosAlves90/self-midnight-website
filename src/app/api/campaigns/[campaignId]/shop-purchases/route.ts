import { assertAccountNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { isShopId, readShopListing } from "@/lib/campaign-shop/contract";
import { computeShopPurchase } from "@/lib/campaign-shop/purchase";
import { campaignFromDocument, verifyCampaignRequest } from "../../campaign-api";

export const runtime = "nodejs";
type Context = { params: Promise<{ campaignId: string }> };
class ShopError extends Error { constructor(readonly status: number, message: string) { super(message); } }
const scopedId = (...parts: string[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");

function member(snapshot: FirebaseFirestore.DocumentSnapshot, uid: string) {
  if (!snapshot.exists) throw new ShopError(404, "Campanha não encontrada.");
  const campaign = campaignFromDocument(snapshot.id, snapshot.data() ?? {});
  const actor = campaign.members.find((entry) => entry.userId === uid);
  if (!actor) throw new ShopError(403, "Acesso restrito aos integrantes da campanha.");
  return { campaign, actor };
}

function fail(error: unknown) {
  return NextResponse.json(
    { message: error instanceof ShopError ? error.message : "Não foi possível concluir a operação da loja." },
    { status: error instanceof ShopError ? error.status : 500 },
  );
}
function verifiedNumber(value: unknown, min = 0): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min) {
    throw new ShopError(400, "Número inválido na operação da loja.");
  }
  return value;
}

export async function GET(request: Request, { params }: Context) {
  const user = await verifyCampaignRequest(request);
  if (!user) return NextResponse.json({ message: "Autenticação necessária." }, { status: 401 });
  try {
    const { campaignId } = await params;
    if (!isShopId(campaignId)) throw new ShopError(400, "Campanha inválida.");
    const campaign = getAdminDb().collection("campaigns").doc(campaignId);
    const { campaign: info, actor } = member(await campaign.get(), user.uid);
    const [wallet, receipts, listings] = await Promise.all([
      campaign.collection("shopWallets").doc(scopedId(user.uid)).get(),
      campaign.collection("shopReceipts").where("buyerId", "==", user.uid).get(),
      campaign.collection("shopListings").where("published", "==", true).get(),
    ]);
    return NextResponse.json({
      credits: wallet.data()?.credits ?? 0,
      purchases: receipts.docs.map((receipt) => ({ ...receipt.data(), id: receipt.id })),
      offers: listings.docs.map((item) => readShopListing(item.id, item.data())).filter((item) => item.published && item.stock !== 0),
      creditRecipients: actor.role === "administrator" ? info.members.map(({ userId }) => userId) : [],
    });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request, { params }: Context) {
  const user = await verifyCampaignRequest(request);
  if (!user) return NextResponse.json({ message: "Autenticação necessária." }, { status: 401 });
  try {
    const { campaignId } = await params;
    if (!isShopId(campaignId)) throw new ShopError(400, "Campanha inválida.");
    const raw = await request.json().catch(() => null);
    if (!raw || typeof raw !== "object" || !isShopId(raw.key)) throw new ShopError(400, "Operação de loja inválida.");
    const db = getAdminDb();
    const reference = db.collection("campaigns").doc(campaignId);
    if (raw.action === "credit") {
      const { recipient, key } = raw;
      if (typeof recipient !== "string" || !recipient || Object.keys(raw).some((field) => !["action","recipient","amount","key"].includes(field))) {
        throw new ShopError(400, "Crédito inválido.");
      }
      const amount = verifiedNumber(raw.amount, 1);
      const receipt = await db.runTransaction(async (tx) => {
        await assertAccountNotUnderErasure(db, user.uid, tx);
        const { campaign, actor } = member(await tx.get(reference), user.uid);
        if (actor.role !== "administrator") throw new ShopError(403, "Somente o mestre pode conceder créditos.");
        if (!campaign.members.some(({ userId }) => userId === recipient)) throw new ShopError(409, "Destinatário fora da campanha.");
        const ledger = reference.collection("shopCreditGrants").doc(scopedId(user.uid, key));
        const account = reference.collection("shopWallets").doc(scopedId(recipient));
        const [old, balance] = await Promise.all([tx.get(ledger), tx.get(account)]);
        if (old.exists) {
          if (old.data()?.recipient !== recipient || old.data()?.amount !== amount) throw new ShopError(409, "Chave de crédito já utilizada.");
          return old.data();
        }
        const credits = (balance.data()?.credits ?? 0) + amount;
        if (!Number.isSafeInteger(credits)) throw new ShopError(409, "Saldo excede o limite.");
        const entry = { recipient, amount, grantedBy: user.uid, createdAt: new Date().toISOString() };
        tx.set(ledger, entry);
        tx.set(account, { credits });
        return entry;
      });
      return NextResponse.json({ receipt });
    }
    if (raw.action !== "buy" || !isShopId(raw.listingId) ||
      Object.keys(raw).some((field) => !["action","key","listingId","quantity","version","price"].includes(field))) {
      throw new ShopError(400, "Pedido de compra inválido.");
    }
    const { listingId, key } = raw;
    const quantity = verifiedNumber(raw.quantity, 1);
    const version = verifiedNumber(raw.version, 1);
    const price = verifiedNumber(raw.price);
    const receipt = await db.runTransaction(async (tx) => {
      await assertAccountNotUnderErasure(db, user.uid, tx);
      member(await tx.get(reference), user.uid);
      const purchase = reference.collection("shopReceipts").doc(scopedId(user.uid, key));
      const item = reference.collection("shopListings").doc(listingId);
      const wallet = reference.collection("shopWallets").doc(scopedId(user.uid));
      const counter = reference.collection("shopCounts").doc(scopedId(user.uid, listingId));
      const [previous, data, balance, count] = await Promise.all([tx.get(purchase), tx.get(item), tx.get(wallet), tx.get(counter)]);
      if (previous.exists) {
        const prior = previous.data();
        if (!prior || prior.listingId !== listingId || prior.quantity !== quantity || prior.unitPrice !== price || prior.listingVersion !== version) {
          throw new ShopError(409, "Chave de compra já utilizada.");
        }
        return prior;
      }
      if (!data.exists) throw new ShopError(409, "Anúncio indisponível.");
      const listing = readShopListing(listingId, data.data() ?? {});
      if (price !== listing.price || version !== listing.version) throw new ShopError(409, "O anúncio mudou. Atualize a loja.");
      let result;
      try { result = computeShopPurchase(listing, balance.data()?.credits ?? 0, count.data()?.quantity ?? 0, quantity); }
      catch (error) { throw new ShopError(409, error instanceof Error ? error.message : "Compra indisponível."); }
      if (!Number.isSafeInteger(listing.version + 1)) throw new ShopError(409, "Versão esgotada.");
      const entry = {
        buyerId: user.uid, listingId, listingVersion: version, name: listing.name, kind: listing.kind,
        quantity, unitPrice: price, total: result.total, createdAt: new Date().toISOString(),
      };
      tx.set(purchase, entry);
      tx.set(wallet, { credits: result.credits });
      tx.set(counter, { quantity: result.cumulative });
      tx.update(item, { stock: result.stock, version: listing.version + 1 });
      return entry;
    });
    return NextResponse.json({ receipt });
  } catch (error) { return fail(error); }
}
