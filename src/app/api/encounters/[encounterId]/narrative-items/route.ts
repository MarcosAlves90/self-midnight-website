import { prepareCombatAudit } from "../../combat-audit";
import { assertTableAccess } from "../../private-table-access";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import type { Transaction, DocumentSnapshot } from "firebase-admin/firestore";
import { narrativeInventoryOwner } from "@/lib/narrative-inventory-paths";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { assertAccountsNotUnderErasure, assertAccountNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import {
  createNarrativeItemOffer, isNarrativeItemQuantity, NarrativeItemConflict,
  normalizeNarrativeItemLabel, resolveNarrativeItemOffer, transferNarrativeItemQuantity,
  type NarrativeItemOffer, type NarrativeItemStack,
} from "@/modules/narrative-items/domain/narrative-item-transfer";
import { EncounterRouteHttpError, mapStoredEncounter, verifyRequest } from "../encounter-route-support";

export const runtime = "nodejs";
type Context = { params: Promise<{ encounterId: string }> };
type Actor = NonNullable<Awaited<ReturnType<typeof verifyRequest>>>;
type Participant = { id: string; label: string; owner: string; characterId: string };
type OfferRecord = NarrativeItemOffer & {
  encounterId: string; ownerId: string; targetOwnerId: string; stackId: string;
  label: string; audience: string[];
};
const MAX_OFFERS = 30;
const MAX_VISIBLE_STACKS = 100;
const hash = (...parts: string[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");
const response = (body: unknown, status = 200) => NextResponse.json(body, {
  status, headers: { "Cache-Control": "private, no-store" },
});
const invalid = () => new EncounterRouteHttpError(400, "Operação de itens inválida.");
const denied = () => new EncounterRouteHttpError(403, "Sua conta não pode realizar esta operação.");
const validHash = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const validDoc = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value !== "." && value !== ".." && !value.includes("/");
const safeVersion = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const readStack = (snapshot: DocumentSnapshot): NarrativeItemStack | undefined => {
  const item = snapshot.data();
  return item && typeof item.label === "string" && safeVersion(item.version) &&
    (item.quantity === 0 || isNarrativeItemQuantity(item.quantity))
    ? { label: item.label, quantity: item.quantity, version: item.version } : undefined;
};
async function tableContext(transaction: Transaction, encounterId: string, actor: Actor) {
  const db = getAdminDb();
  const reference = db.collection("encounters").doc(encounterId);
  const snapshot = await transaction.get(reference);
  if (!snapshot.exists) throw new EncounterRouteHttpError(404, "Mesa não encontrada.");
  await assertTableAccess(db, transaction, snapshot.data(), actor, () => new EncounterRouteHttpError(404, "Mesa não encontrada."));
  const document = mapStoredEncounter(snapshot.id, snapshot.data()!);
  if (!document.tabletop || document.status !== "active")
    throw new EncounterRouteHttpError(409, "A mesa não está disponível.");
  const members = new Set([...document.participantUserIds, document.adminId]);
  if (!actor.isAdministrator && !members.has(actor.uid)) throw denied();
  const participants = Object.values(document.state.participants).flatMap((row): Participant[] => {
    const owner = getEncounterParticipantUserId(row);
    if (!owner || !members.has(owner) || !validDoc(owner) || !row.characterId || !validDoc(row.characterId) ||
        row.kind === "object" || row.npcCampaignId || row.vehicleProfile ||
        document.session?.participants[row.id]?.kind !== "character") return [];
    return [{ id: row.id, label: row.label, owner, characterId: row.characterId }];
  });
  const participant = (id: unknown) => participants.find((entry) => entry.id === id);
  const personal = ({owner,characterId}: Participant) => narrativeInventoryOwner(db, owner)
    .collection("sheets").doc(characterId).collection("stacks");
  const owned = participants.filter(({owner}) => owner === actor.uid);
  const scope = hash(encounterId, actor.uid);
  const offers = reference.collection("narrativeOffers");
  const pointers = (uid: string) => narrativeInventoryOwner(db, uid).collection("offers");
  return { reference, document, owned, participants, participant, personal, pointers, scene: reference.collection("narrativeSceneItems"), offers, scope };
}
const publicParticipant = ({ id, label }: Participant) => ({ id, label });
const failure = (error: unknown) => {
  if (error instanceof EncounterRouteHttpError) return response({ message: error.message }, error.status);
  if (error instanceof NarrativeItemConflict) return response({ message: error.message }, 409);
  if (error instanceof Error && error.name === "AccountErasureWriteLocked") return response({ message: error.message }, 409);
  console.error("[TableItems]", error);
  return response({ message: "Não foi possível consultar ou alterar os itens." }, 500);
};

export async function GET(request: Request, { params }: Context) {
  const actor = await verifyRequest(request);
  if (!actor) return response({ message: "Usuário não autenticado." }, 401);
  try {
    const { encounterId } = await params;
    const selected = new URL(request.url).searchParams.get("sheet");
    const view = await getAdminDb().runTransaction(async (transaction) => {
      const table = await tableContext(transaction, encounterId, actor);
      const sheet = selected === null ? table.owned[0] : table.owned.find(({id}) => id === selected);
      if (!sheet && selected !== null) throw denied();
      const stock = (collection: FirebaseFirestore.CollectionReference) =>
        transaction.get(collection.where("quantity", ">", 0).limit(MAX_VISIBLE_STACKS));
      const [own, scene, offers] = await Promise.all([
        sheet ? stock(table.personal(sheet)) : undefined,
        actor.isAdministrator ? stock(table.scene) : undefined,
        transaction.get(table.offers.where("audience", "array-contains", table.scope).limit(MAX_OFFERS)),
      ]);
      const visible = (rows: FirebaseFirestore.QuerySnapshot | undefined) => rows?.docs.flatMap((doc) => {
        const item = readStack(doc);
        return item ? [{ id: doc.id, ...item }] : [];
      }) ?? [];
      return {
        selected: sheet?.id ?? null, owned: table.owned.map(publicParticipant),
        recipients: table.participants.map(publicParticipant),
        items: visible(own), scene: visible(scene), canManageScene: actor.isAdministrator,
        offers: offers.docs.flatMap((doc) => {
          const entry = doc.data() as OfferRecord;
          const sender = table.participant(entry.sourceId), recipient = table.participant(entry.destinationId);
          return entry.encounterId === encounterId && entry.status === "pending" &&
            (entry.ownerId === actor.uid || entry.targetOwnerId === actor.uid)
            ? [{ id: doc.id, version: entry.version, item: entry.label, quantity: entry.quantity,
                from: sender?.owner === entry.ownerId ? sender.label : "Ficha indisponível",
                to: recipient?.owner === entry.targetOwnerId ? recipient.label : "Ficha indisponível",
                incoming: entry.targetOwnerId === actor.uid }] : [];
        }),
      };
    }, { readOnly: true });
    return response(view);
  } catch (error) { return failure(error); }
}

export async function POST(request: Request, { params }: Context) {
  const actor = await verifyRequest(request);
  if (!actor) return response({ message: "Usuário não autenticado." }, 401);
  try {
    const { encounterId } = await params;
    const body: unknown = await request.json().catch(() => null);
    if (typeof body !== "object" || !body || Array.isArray(body)) throw invalid();
    const input = body as Record<string, unknown>;
    const result = await getAdminDb().runTransaction(async (transaction) => {
      const table = await tableContext(transaction, encounterId, actor);
      await assertAccountNotUnderErasure(getAdminDb(), actor.uid, transaction);
      const action = input.type === "respond" || input.type === "stock" || input.type === "handoff" || input.type === "offer"
        ? input.type : "invalid";
      const audit = await prepareCombatAudit(transaction, table.reference, table.document,
        { state: table.document.state, session: table.document.session }, actor,
        "narrative-item-" + action, request, input,
        (status, message) => new EncounterRouteHttpError(status, message), { privateRecord: true });
      if (input.type === "respond") {
        if (!validHash(input.offerId) || !safeVersion(input.version) ||
            (input.decision !== "accept" && input.decision !== "decline" && input.decision !== "cancel")) throw invalid();
        const ref = table.offers.doc(input.offerId);
        const existing = await transaction.get(ref);
        const offer = existing.data() as OfferRecord | undefined;
        if (!offer || offer.encounterId !== encounterId || !validDoc(offer.ownerId) || !validDoc(offer.targetOwnerId) ||
            (input.decision === "cancel" ? offer.ownerId !== actor.uid : offer.targetOwnerId !== actor.uid)) throw denied();
        await assertAccountsNotUnderErasure(getAdminDb(), [offer.ownerId, offer.targetOwnerId], transaction);
        const clearOffer = () => {
          // Keep only an anonymous nonce marker. A retry of the original POST
          // must not recreate a refused, cancelled, or already delivered offer.
          transaction.set(ref, { status: "resolved" });
          transaction.delete(table.pointers(offer.ownerId).doc(ref.id));
          transaction.delete(table.pointers(offer.targetOwnerId).doc(ref.id));
        };
        if (input.decision === "decline" || input.decision === "cancel") {
          resolveNarrativeItemOffer(offer, input.version, "decline");
          clearOffer();
          audit.record({}, true);
          return { status: input.decision === "cancel" ? "cancelled" : "declined" };
        }
        const sender = table.participant(offer.sourceId), receiver = table.participant(offer.destinationId);
        if (!sender || !receiver || sender.owner !== offer.ownerId || receiver.owner !== actor.uid ||
            !validHash(offer.stackId)) throw new NarrativeItemConflict("As fichas da oferta precisam continuar na mesa.");
        await assertAccountsNotUnderErasure(getAdminDb(), [sender.owner, receiver.owner], transaction);
        const from = table.personal(sender).doc(offer.stackId), to = table.personal(receiver).doc(offer.stackId);
        const [source, destination] = await transaction.getAll(from, to);
        await verifySheetBindings(transaction, [sender, receiver]);
        const change = resolveNarrativeItemOffer(offer, input.version, "accept", readStack(source), readStack(destination)).movement!;
        transaction.set(from, change.source);
        transaction.set(to, change.destination);
        clearOffer();
        audit.record({}, true);
        return { status: "accepted", from: sender.label, to: receiver.label, item: offer.label, quantity: offer.quantity };
      }
      if (!isNarrativeItemQuantity(input.quantity)) throw invalid();
      if (input.type === "stock") {
        if (!actor.isAdministrator) throw denied();
        const label = normalizeNarrativeItemLabel(input.label);
        const ref = table.scene.doc(hash(label));
        const before = readStack(await transaction.get(ref));
        const quantity = input.quantity + (before?.quantity ?? 0);
        if (!isNarrativeItemQuantity(quantity)) throw new NarrativeItemConflict("Essa pilha já está cheia.");
        transaction.set(ref, { label, quantity, version: (before?.version ?? 0) + 1 });
        audit.record({}, true);
        return { status: "stocked" };
      }
      if (!validHash(input.stackId) || !safeVersion(input.sourceVersion)) throw invalid();
      const receiver = table.participant(input.destinationId);
      if (!receiver) throw denied();
      if (input.type === "handoff") {
        if (!actor.isAdministrator) throw denied();
        const from = table.scene.doc(input.stackId), to = table.personal(receiver).doc(input.stackId);
        await assertAccountsNotUnderErasure(getAdminDb(), [receiver.owner], transaction);
        const [source, destination] = await transaction.getAll(from, to);
        await verifySheetBindings(transaction, [receiver]);
        const movement = transferNarrativeItemQuantity(readStack(source), readStack(destination), input.quantity, input.sourceVersion);
        transaction.set(from, movement.source);
        transaction.set(to, movement.destination);
        audit.record({}, true);
        return { status: "handed-off", from: "Cenário", to: receiver.label, item: movement.source.label, quantity: input.quantity };
      }
      if (input.type !== "offer" || typeof input.nonce !== "string" || !/^[0-9a-f-]{36}$/i.test(input.nonce)) throw invalid();
      const sender = table.owned.find(({ id }) => id === input.sourceId);
      if (!sender || sender.owner === receiver.owner) throw denied();
      await assertAccountsNotUnderErasure(getAdminDb(), [receiver.owner], transaction);
      const offerId = hash(encounterId, sender.owner, input.nonce);
      const ref = table.offers.doc(offerId);
      const existing = await transaction.get(ref);
      if (existing.exists) throw new NarrativeItemConflict("Essa solicitação já criou uma oferta.");
      const receiverScope = hash(encounterId, receiver.owner);
      const [stock, inbox, outbox, senderPointers, receiverPointers] = await Promise.all([
        transaction.get(table.personal(sender).doc(input.stackId)),
        transaction.get(table.offers.where("audience", "array-contains", receiverScope).limit(MAX_OFFERS)),
        transaction.get(table.offers.where("audience", "array-contains", table.scope).limit(MAX_OFFERS)),
        transaction.get(table.pointers(sender.owner).limit(100)),
        transaction.get(table.pointers(receiver.owner).limit(100)),
      ]);
      await verifySheetBindings(transaction, [sender, receiver]);
      if (inbox.size >= MAX_OFFERS || outbox.size >= MAX_OFFERS || senderPointers.size >= 100 || receiverPointers.size >= 100)
        throw new NarrativeItemConflict("Resolva algumas ofertas antes de abrir outras.");
      const item = readStack(stock);
      if (!item || item.version !== input.sourceVersion) throw new NarrativeItemConflict("O item mudou. Atualize a lista antes de oferecer.");
      const offer = createNarrativeItemOffer(item, { sourceId: sender.id, destinationId: receiver.id, quantity: input.quantity });
      const record: OfferRecord = { ...offer, encounterId, ownerId: sender.owner, targetOwnerId: receiver.owner,
        stackId: input.stackId, label: item.label, audience: [table.scope, receiverScope] };
      transaction.create(ref, record);
      transaction.create(table.pointers(sender.owner).doc(ref.id), { path: ref.path });
      transaction.create(table.pointers(receiver.owner).doc(ref.id), { path: ref.path });
      audit.record({}, true);
      return { status: "offered", id: offerId, item: item.label, to: receiver.label, quantity: offer.quantity };
    });
    return response(result);
  } catch (error) { return failure(error); }
}

async function verifySheetBindings(transaction: Transaction, participants: readonly Participant[]) {
  const db = getAdminDb();
  const bound = await transaction.getAll(...participants.map(({owner,characterId}) =>
    db.collection("users").doc(owner).collection("characters").doc(characterId)));
  if (bound.some((sheet, i) => sheet.data()?.userId !== participants[i].owner))
    throw new NarrativeItemConflict("Uma das fichas não está mais disponível.");
}
