import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { AccountErasureWriteLocked, assertAccountNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { changeDragLease, isCanvasArtTarget, parseDragMessage, sameDragTarget, type ConfirmedDrag, type DragLease, type DragProjection, type DragTarget } from "@/lib/tabletop-drag";
import { artImages, imageFrame, strokeFrame, type MapArtImage, type MapArtImageManifest, type MapArtPoint, type MapArtStroke, type MapArtTextManifest } from "@/lib/tabletop-map-art";
import { isCreatedObjectParticipant, listEncounterMapParticipantIds } from "@/modules/encounter-state/domain/created-object-participants";
import { assertEncounterMutationAllowed, EncounterMutationBlockedError } from "@/modules/encounter-state/domain/interpose-mutation-policy";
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

async function readAnchor(
  transaction: FirebaseFirestore.Transaction,
  art: FirebaseFirestore.CollectionReference,
  encounter: ReturnType<typeof mapStoredEncounter>,
  target: DragTarget,
): Promise<{ position: MapArtPoint; revision: number; locked?: boolean } | undefined> {
  if (isCanvasArtTarget(target)) {
    const layer = target.kind === "stroke" ? "drawing" : target.kind;
    const data = (await transaction.get(art.doc(layer))).data();
    const objects = target.kind === "image"
      ? artImages(data as MapArtImage | MapArtImageManifest | undefined)
      : target.kind === "stroke"
        ? (data?.strokes as MapArtStroke[] | undefined) ?? []
        : (data as MapArtTextManifest | undefined)?.texts ?? [];
    const object = objects.find(({ id }) => id === target.id);
    if (!object) return;
    const position = "anchor" in object ? object.anchor : "points" in object ? strokeFrame(object) : imageFrame(object);
    return { position, revision: object.revision ?? 0, locked: object.positionLocked };
  }
  if (target.kind === "marker") {
    const marker = encounter.state.tabletopAssets?.markers.find(({ id }) => id === target.id);
    return marker && { position: marker.position, revision: encounter.version, locked: marker.positionLocked };
  }
  const { state } = encounter;
  if (!Object.hasOwn(state.participants, target.id) || !listEncounterMapParticipantIds(state).includes(target.id)) return;
  const participant = state.participants[target.id];
  if (target.kind === "remote-vehicle")
    return participant.vehicleControlMode === "remote" && participant.vehiclePosition
      ? { position: participant.vehiclePosition, revision: encounter.version, locked: participant.vehiclePositionLocked } : undefined;
  return participant.position && !isCreatedObjectParticipant(state, target.id)
    ? { position: participant.position, revision: encounter.version, locked: participant.positionLocked } : undefined;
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
      const [tableDoc, ownerDoc, projectionDoc] = await transaction.getAll(table, owner, projection);
      const data = tableDoc.data();
      if (data?.tabletop !== true || data.status !== "active")
        throw new EncounterRouteHttpError(404, "Mesa indisponível.");
      await assertAccountNotUnderErasure(db, actor.uid, transaction);
      const access = await readPrivateTableAccess(db, transaction, data, actor.uid);
      if (access !== null && access !== "owner-gm") throw new EncounterRouteHttpError(404, "Mesa indisponível.");
      const now = Date.now();
      const encounter = mapStoredEncounter(encounterId, data);
      const old = projectionDoc.data() as DragProjection | undefined;
      let settling = (old?.settling ?? []).filter((entry) => entry.expiresAt > now);
      let previous = ownerDoc.data() as DragLease | undefined;
      const prove = async (gesture: string, target: DragTarget): Promise<ConfirmedDrag | undefined> => {
        const head = old?.head;
        if (!head || head.phase !== "drop" || head.gesture !== gesture || !sameDragTarget(head.target, target)) return;
        const anchor = await readAnchor(transaction, art, encounter, target);
        if (!anchor || anchor.revision <= target.revision || anchor.position.x !== head.position.x || anchor.position.y !== head.position.y) return;
        return { ...head, phase: "drop", confirmedRevision: anchor.revision };
      };
      // A new sender need not wait for the outgoing tab to deliver its receipt.
      // A changed revision alone is insufficient: verify the stored anchor too.
      if (previous?.phase === "drop" && previous.expiresAt > now && previous.gesture !== message.gesture &&
          message.sequence === 0 && (message.type === "move" || message.type === "drop")) {
        const receipt = await prove(previous.gesture, previous.target);
        if (receipt) {
          settling = [receipt, ...settling].slice(0, 3);
          previous = { ...previous, phase: "confirm" };
        }
      }
      const change = changeDragLease(previous, message, actor.uid, now);
      if (change.status === "conflict" || change.status === "throttled") return change.status;
      if (change.status === "publish") {
        if (!isCanvasArtTarget(message.target)) assertEncounterMutationAllowed(encounter.state);
        const anchor = await readAnchor(transaction, art, encounter, message.target);
        if (!anchor || anchor.locked || anchor.revision !== message.target.revision) return "conflict";
      } else if (change.status === "confirm") {
        const receipt = await prove(message.gesture, message.target);
        if (!receipt) return "conflict";
        settling = [receipt, ...settling].slice(0, 3);
      }
      const next: DragProjection = { version: Math.max(now, (old?.version ?? 0) + 1), settling,
        ...(change.status === "publish" ? { head: change.preview } : {}) };
      const expiry = Math.max(change.lease.expiresAt, ...settling.map((entry) => entry.expiresAt));
      transaction.set(owner, { ...change.lease, dragPurgeAt: new Date(change.lease.expiresAt) });
      transaction.set(projection, { ...next, dragPurgeAt: new Date(expiry) });
      return "ok";
    });
    if (status === "conflict") return NextResponse.json({ message: "O elemento mudou ou outra movimentação está ativa." }, { status: 409, headers });
    return NextResponse.json({ ok: true, published: status !== "throttled" }, { headers });
  } catch (error) {
    if (error instanceof EncounterRouteHttpError || error instanceof TabletopError)
      return NextResponse.json({ message: error.message }, { status: error.status, headers });
    if (error instanceof EncounterMutationBlockedError)
      return NextResponse.json({ message: error.message }, { status: 409, headers });
    if (error instanceof AccountErasureWriteLocked)
      return NextResponse.json({ message: "Alterações na conta estão bloqueadas." }, { status: 409, headers });
    return NextResponse.json({ message: "Prévia de movimento indisponível." }, { status: 503, headers });
  }
}
