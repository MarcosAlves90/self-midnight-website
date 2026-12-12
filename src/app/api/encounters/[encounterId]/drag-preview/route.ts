import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { AccountErasureWriteLocked, assertAccountNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { changeDragLease, isCanvasArtTarget, parseDragMessage, type DragLease, type DragTarget } from "@/lib/tabletop-drag";
import { artImages, type MapArtImage, type MapArtImageManifest, type MapArtStroke, type MapArtTextManifest } from "@/lib/tabletop-map-art";
import { isCreatedObjectParticipant, listEncounterMapParticipantIds } from "@/modules/encounter-state/domain/created-object-participants";
import { TabletopError } from "@/services/repository/tabletop-roster";
import { readPrivateTableAccess } from "../../private-table-access";
import { EncounterRouteHttpError, mapStoredEncounter, verifyRequest } from "../encounter-route-support";

export const runtime = "nodejs";
type Context = { params: Promise<{ encounterId: string }> };
const headers = { "Cache-Control": "private, no-store" };

async function readMessage(request: Request) {
  const invalid = () => new EncounterRouteHttpError(400, "Prévia de movimento inválida.");
  const reader = request.body?.getReader();
  if (!reader) throw invalid();
  const bytes = new Uint8Array(2048);
  let length = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      if (length + next.value.length > bytes.length) {
        void reader.cancel().catch(() => undefined);
        throw new EncounterRouteHttpError(413, "Prévia de movimento grande demais.");
      }
      bytes.set(next.value, length);
      length += next.value.length;
    }
  } finally { reader.releaseLock(); }
  let input: unknown;
  try { input = JSON.parse(new TextDecoder().decode(bytes.subarray(0, length))); }
  catch { throw invalid(); }
  const message = parseDragMessage(input);
  if (!message) throw invalid();
  return message;
}

async function movable(
  transaction: FirebaseFirestore.Transaction,
  art: FirebaseFirestore.CollectionReference,
  encounter: ReturnType<typeof mapStoredEncounter>,
  target: DragTarget,
) {
  if (isCanvasArtTarget(target)) {
    const layer = target.kind === "stroke" ? "drawing" : target.kind;
    const data = (await transaction.get(art.doc(layer))).data();
    const objects = target.kind === "image"
      ? artImages(data as MapArtImage | MapArtImageManifest | undefined)
      : target.kind === "stroke"
        ? (data?.strokes as MapArtStroke[] | undefined) ?? []
        : (data as MapArtTextManifest | undefined)?.texts ?? [];
    const object = objects.find(({ id }) => id === target.id);
    return !!object && !object.positionLocked && (object.revision ?? 0) === target.revision;
  }
  if (encounter.version !== target.revision) return false;
  if (target.kind === "marker") {
    const marker = encounter.state.tabletopAssets?.markers.find(({ id }) => id === target.id);
    return !!marker && !marker.positionLocked;
  }
  const { state } = encounter;
  if (!Object.hasOwn(state.participants, target.id) || !listEncounterMapParticipantIds(state).includes(target.id)) return false;
  const participant = state.participants[target.id];
  if (target.kind === "remote-vehicle")
    return participant.vehicleControlMode === "remote" && !!participant.vehiclePosition && !participant.vehiclePositionLocked;
  return !!participant.position && !participant.positionLocked && !isCreatedObjectParticipant(state, target.id);
}

export async function POST(request: Request, { params }: Context) {
  const actor = await verifyRequest(request);
  if (!actor) return NextResponse.json({ message: "Sessão inválida." }, { status: 401, headers });
  if (!actor.isAdministrator) return NextResponse.json({ message: "Somente o mestre pode mover peças." }, { status: 403, headers });
  try {
    const message = await readMessage(request);
    const { encounterId } = await params;
    const db = getAdminDb();
    const table = db.collection("encounters").doc(encounterId);
    const art = table.collection("mapArt");
    const owner = art.doc("dragLease");
    const projection = art.doc("drag");
    const status = await db.runTransaction(async (transaction) => {
      const [tableDoc, ownerDoc] = await transaction.getAll(table, owner);
      const data = tableDoc.data();
      if (data?.tabletop !== true || data.status !== "active")
        throw new EncounterRouteHttpError(404, "Mesa indisponível.");
      await assertAccountNotUnderErasure(db, actor.uid, transaction);
      const access = await readPrivateTableAccess(db, transaction, data, actor.uid);
      if (access !== null && access !== "owner-gm") throw new EncounterRouteHttpError(404, "Mesa indisponível.");
      const now = Date.now();
      const encounter = mapStoredEncounter(encounterId, data);
      const previous = ownerDoc.data() as DragLease | undefined;
      // A completed durable write advances the old target revision. The old
      // projection can linger for lagging listeners, but no longer owns the board.
      const staleLease = previous && previous.gesture !== message.gesture && previous.phase !== "cancel" &&
        previous.expiresAt > now && !await movable(transaction, art, encounter, previous.target);
      const change = changeDragLease(staleLease ? undefined : previous, message, actor.uid, now);
      if (change.status === "conflict" || change.status === "throttled") return change.status;
      if (change.status === "publish" && !await movable(transaction, art, encounter, message.target))
        return "conflict";
      const dragPurgeAt = new Date(change.lease.expiresAt);
      transaction.set(owner, { ...change.lease, dragPurgeAt });
      if (change.status === "publish") transaction.set(projection, { ...change.preview, dragPurgeAt });
      else transaction.delete(projection);
      return "ok";
    });
    if (status === "conflict") return NextResponse.json({ message: "O elemento mudou ou outra movimentação está ativa." }, { status: 409, headers });
    return NextResponse.json({ ok: true, published: status !== "throttled" }, { headers });
  } catch (error) {
    if (error instanceof EncounterRouteHttpError || error instanceof TabletopError)
      return NextResponse.json({ message: error.message }, { status: error.status, headers });
    if (error instanceof AccountErasureWriteLocked)
      return NextResponse.json({ message: "Alterações na conta estão bloqueadas." }, { status: 409, headers });
    return NextResponse.json({ message: "Prévia de movimento indisponível." }, { status: 503, headers });
  }
}
