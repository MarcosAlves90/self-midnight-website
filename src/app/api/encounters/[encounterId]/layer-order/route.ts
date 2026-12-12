import { prepareCanvasAudit } from "../../canvas-audit";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { assertEligibleTabletopAccount } from "@/lib/tabletop-account-access";
import { artImages, type MapArtImage, type MapArtImageManifest, type MapArtStroke, type MapArtTextManifest } from "@/lib/tabletop-map-art";
import { tabletopLayerInventory } from "@/modules/encounter-state/domain/tabletop-layer-inventory";
import { normalizeTabletopLayerOrder, reorderTabletopLayer, type TabletopLayerCommand, type TabletopLayerObject, type TabletopLayerOrder } from "@/modules/encounter-state/domain/tabletop-layer-order";
import { TabletopError } from "@/services/repository/tabletop-roster";
import { readPrivateTableAccess } from "../../private-table-access";
import { EncounterRouteHttpError, mapStoredEncounter, verifyRequest } from "../encounter-route-support";

export const runtime = "nodejs";
type Context = { params: Promise<{ encounterId: string }> };
type Actor = NonNullable<Awaited<ReturnType<typeof verifyRequest>>>;
const headers = { "Cache-Control": "private, no-store" };
const unavailable = () => new EncounterRouteHttpError(404, "Mesa indisponível.");
const conflict = () => new EncounterRouteHttpError(409, "A ordem da mesa mudou. Tente novamente.");

function objectRef(value: unknown): TabletopLayerObject | undefined {
  if (!value || typeof value !== "object") return;
  const { id, kind } = value as Record<string, unknown>;
  if (typeof id !== "string" || id.length < 1 || id.length > 256) return;
  if (kind === "image" || kind === "stroke" || kind === "text" || kind === "participant" || kind === "marker" || kind === "remote-vehicle")
    return { id, kind };
}

async function parseCommand(request: Request) {
  const reader = request.body?.getReader();
  const fail = () => new EncounterRouteHttpError(400, "Comando de ordem inválido.");
  if (!reader) throw fail();
  const buffer = new Uint8Array(4096);
  let length = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      if (length + part.value.length > buffer.length) {
        void reader.cancel().catch(() => undefined);
        throw fail();
      }
      buffer.set(part.value, length);
      length += part.value.length;
    }
  } finally { reader.releaseLock(); }
  let raw: Record<string, unknown>;
  try { raw = JSON.parse(new TextDecoder().decode(buffer.subarray(0, length))); }
  catch { throw fail(); }
  if (!raw || typeof raw !== "object") throw fail();
  const target = objectRef(raw.target);
  const { expected, command } = raw;
  if (!target || typeof expected !== "string" || !/^[a-f0-9]{64}$/.test(expected) ||
      !(command === "forward" || command === "backward" || command === "to-front" || command === "to-back")) throw fail();
  return { target, expected, command: command as TabletopLayerCommand };
}

function token(order: TabletopLayerOrder, tableVersion: number): string {
  return createHash("sha256").update(JSON.stringify([tableVersion, order])).digest("hex");
}

function respondError(error: unknown) {
  if (error instanceof EncounterRouteHttpError || error instanceof TabletopError)
    return NextResponse.json({ message: error.message }, { headers, status: error.status });
  return NextResponse.json({ message: "A ordem das peças está indisponível." }, { headers, status: 503 });
}

async function access(
  db: FirebaseFirestore.Firestore, transaction: FirebaseFirestore.Transaction,
  data: FirebaseFirestore.DocumentData | undefined, actor: Actor, write: boolean,
) {
  if (data?.tabletop !== true || data.status !== "active") throw unavailable();
  const privateRole = await readPrivateTableAccess(db, transaction, data, actor.uid);
  if (privateRole !== null) {
    const owner = privateRole === "owner-gm";
    if (privateRole === "unavailable" || actor.isAdministrator !== owner || (write && !owner)) throw unavailable();
    return owner;
  }
  // Claims are only a read shortcut for non-private tables. Verify active authority for every mutation.
  if (write) {
    const account = await assertEligibleTabletopAccount(db, transaction, actor.uid);
    if (!actor.isAdministrator || !account.administrator) throw unavailable();
    return true;
  }
  if (!actor.isAdministrator && (!Array.isArray(data.participantUserIds) || !data.participantUserIds.includes(actor.uid)))
    throw unavailable();
  return actor.isAdministrator;
}

async function transact(request: Request, { params }: Context, write: boolean) {
  const actor = await verifyRequest(request);
  if (!actor) return respondError(new EncounterRouteHttpError(401, "Sessão inválida."));
  try {
    if (write && !actor.isAdministrator) throw unavailable();
    const command = write ? await parseCommand(request) : undefined;
    const { encounterId } = await params;
    const db = getAdminDb();
    const table = db.collection("encounters").doc(encounterId);
    const art = table.collection("mapArt");
    const levels = art.doc("layers");
    const snapshot = await db.runTransaction(async (transaction) => {
      const data = (await transaction.get(table)).data();
      const canEdit = await access(db, transaction, data, actor, write);
      const { state, version } = mapStoredEncounter(encounterId, data!);
      const [orderDoc, imagesDoc, strokesDoc, textsDoc] = await transaction.getAll(levels, art.doc("image"), art.doc("drawing"), art.doc("text"));
      const record = orderDoc.data()?.order;
      const stored = Array.isArray(record) ? record.flatMap((value) => {
        const ref = objectRef(value);
        return ref ? [ref] : [];
      }) : [];
      const images = artImages(imagesDoc.data() as MapArtImage | MapArtImageManifest | undefined);
      const drawing = strokesDoc.data();
      const strokes: MapArtStroke[] = Array.isArray(drawing?.strokes) ? drawing.strokes : [];
      // A tabletop's existing authorized map presents its placed participant projections, assets and
      // artwork to all admitted viewers. Never enumerate unplaced/hidden source sheets or return raw saved ids.
      const texts = (textsDoc?.data() as MapArtTextManifest | undefined)?.texts ?? [];
      const order = normalizeTabletopLayerOrder(tabletopLayerInventory(state, images, strokes, texts), stored);
      const expected = canEdit ? token(order, version) : undefined;
      if (!command) return { order, expected, version };
      if (command.expected !== expected) throw conflict();
      const result = reorderTabletopLayer(order, command.target, command.command);
      if (result.status !== "changed") throw conflict();
      const audit = await prepareCanvasAudit(transaction, table, data!, actor.uid, "canvas-layer-order", [command.target], request);
      const patch = { version: version + 1, updatedAt: new Date() };
      transaction.set(levels, { order: result.order });
      transaction.update(table, patch);
      audit?.capture(patch);
      audit?.markSecondaryWrite();
      audit?.finish();
      return { order: result.order, expected: token(result.order, version + 1), version: version + 1 };
    }, command ? undefined : { readOnly: true });
    return NextResponse.json(snapshot, { headers });
  } catch (error) { return respondError(error); }
}

export function GET(request: Request, context: Context) { return transact(request, context, false); }
export function POST(request: Request, context: Context) { return transact(request, context, true); }
