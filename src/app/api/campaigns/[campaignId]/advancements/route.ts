import { assertAccountNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter, serializeAttributes, serializeSkills } from "@/lib/mappers/character-mapper";
import { advanceCharacterSheet, validateAdvancementLines } from "@/lib/character-advancement";
import { campaignFromDocument, verifyCampaignRequest } from "../../campaign-api";

export const runtime = "nodejs";
type Context = { params: Promise<{ campaignId: string }> };
const validId = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const identity = (...parts: string[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");
class AdvancementError extends Error { constructor(readonly status: number, message: string) { super(message); } }

function references(campaignId: string, uid: string, characterId: string) {
  const db = getAdminDb();
  const campaign = db.collection("campaigns").doc(campaignId);
  const sheet = db.collection("users").doc(uid).collection("characters").doc(characterId);
  const review = db.collection("narrativeReviews").doc(identity(campaignId, uid, characterId))
    .collection("history").orderBy("sequence", "desc").limit(1);
  return { db, campaign, sheet, review, spending: sheet.collection("advancementState").doc("spent"), history: sheet.collection("advancementHistory") };
}

function requireEligible(campaign: FirebaseFirestore.DocumentSnapshot, sheet: FirebaseFirestore.DocumentSnapshot, uid: string, characterId: string) {
  if (!campaign.exists || !sheet.exists) throw new AdvancementError(404, "Campanha ou ficha não encontrada.");
  const member = campaignFromDocument(campaign.id, campaign.data() ?? {}).members.find(({ userId }) => userId === uid);
  if (!member?.characterIds.includes(characterId) || sheet.data()?.userId !== uid) throw new AdvancementError(403, "Somente a ficha própria vinculada pode avançar.");
  return mapFirestoreToCharacter(sheet.id, sheet.data() ?? {});
}

function approvalCurrent(result: FirebaseFirestore.QuerySnapshot, sheet: FirebaseFirestore.DocumentSnapshot) {
  const last = result.docs[0]?.data();
  const time = sheet.updateTime;
  return Boolean(time && last?.kind === "approved" && last.revision === `${time.seconds}:${time.nanoseconds}`);
}

function failure(error: unknown) {
  return NextResponse.json({ message: error instanceof AdvancementError ? error.message : "Não foi possível avançar a ficha." },
    { status: error instanceof AdvancementError ? error.status : 500 });
}

export async function GET(request: Request, { params }: Context) {
  const actor = await verifyCampaignRequest(request);
  if (!actor) return NextResponse.json({ message: "Autenticação necessária." }, { status: 401 });
  try {
    const { campaignId } = await params;
    const characterId = new URL(request.url).searchParams.get("characterId");
    if (!validId(campaignId) || !validId(characterId)) throw new AdvancementError(400, "Campanha ou ficha inválida.");
    const refs = references(campaignId, actor.uid, characterId);
    const [campaign, sheet, approval, spending, history] = await Promise.all([
      refs.campaign.get(), refs.sheet.get(), refs.review.get(), refs.spending.get(),
      refs.history.orderBy("createdAt", "desc").limit(20).get(),
    ]);
    const character = requireEligible(campaign, sheet, actor.uid, characterId);
    const spent = spending.data()?.spent ?? 0;
    return NextResponse.json({
      approved: approvalCurrent(approval, sheet),
      version: character.version,
      awardedRemaining: Math.max(0, (character.awardedPowerPoints ?? 0) - spent),
      history: history.docs.map((entry) => ({ ...entry.data(), id: entry.id })),
      attributes: character.attributes.map(({ id, name }) => ({ id, name })),
      skills: character.skills.filter(({ isTemplate }) => !isTemplate).map(({ id, name }) => ({ id, name })),
    });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request, { params }: Context) {
  const actor = await verifyCampaignRequest(request);
  if (!actor) return NextResponse.json({ message: "Autenticação necessária." }, { status: 401 });
  try {
    const { campaignId } = await params;
    const raw = await request.json().catch(() => null);
    if (!raw || typeof raw !== "object" || Array.isArray(raw) ||
      !validId(campaignId) || !validId(raw.characterId) || !validId(raw.key) ||
      !Number.isSafeInteger(raw.version) || raw.version < 1 ||
      Object.keys(raw).some((field) => !["characterId", "key", "version", "lines"].includes(field))) {
      throw new AdvancementError(400, "Avanço inválido.");
    }
    let lines;
    try { lines = validateAdvancementLines(raw.lines); }
    catch (error) { throw new AdvancementError(400, (error as Error).message); }
    const { characterId, key, version } = raw;
    const refs = references(campaignId, actor.uid, characterId);
    const historyRef = refs.history.doc(identity(campaignId, key));
    const receipt = await refs.db.runTransaction(async (tx) => {
      await assertAccountNotUnderErasure(refs.db, actor.uid, tx);
      const [campaign, sheet, prior, spending, approval] = await Promise.all([
        tx.get(refs.campaign), tx.get(refs.sheet), tx.get(historyRef), tx.get(refs.spending), tx.get(refs.review),
      ]);
      const current = requireEligible(campaign, sheet, actor.uid, characterId);
      const signature = JSON.stringify([version, lines]);
      if (prior.exists) {
        if (prior.data()?.signature !== signature) throw new AdvancementError(409, "Chave de avanço já utilizada.");
        return prior.data();
      }
      if (current.version !== version) throw new AdvancementError(409, "Ficha mudou. Atualize antes de confirmar.");
      if (!approvalCurrent(approval, sheet)) throw new AdvancementError(409, "O mestre precisa aprovar a revisão atual da ficha antes do avanço.");
      const paid = spending.data()?.spent ?? 0;
      if (!Number.isSafeInteger(paid) || paid < 0 || !Number.isSafeInteger(version + 1)) throw new AdvancementError(409, "Histórico de avanço inválido.");
      let result;
      try { result = advanceCharacterSheet(current, lines, paid); }
      catch (error) { throw new AdvancementError(409, (error as Error).message); }
      const now = new Date();
      const entry = { campaignId, actorId: actor.uid, lines, signature, cost: result.cost, availableAfter: result.availableAfter, createdAt: now.toISOString() };
      tx.update(refs.sheet, {
        attributes: serializeAttributes(result.sheet.attributes), skills: serializeSkills(result.sheet.skills),
        defenses: result.sheet.defenses, version: version + 1, updatedAt: now,
      });
      tx.set(refs.spending, { spent: result.spentAfter });
      tx.set(historyRef, entry);
      return entry;
    });
    return NextResponse.json({ receipt });
  } catch (error) { return failure(error); }
}
