import { prepareCanvasAudit } from "../../canvas-audit";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { assertAccountNotUnderErasure, AccountErasureWriteLocked } from "@/lib/account-erasure-write-guard";
import { equalTabletopLabelStyle } from "@/lib/tabletop-text-style";
import { artImages, canPlaceMapArt, imageFrame, mapPointerLifetime, maxMapImageBytes, maxMapImages, maxMapStrokes, maxMapTexts, mapTextCreateLifetimeMs, mapTextCreateFutureSkewMs, minMapPointerInterval, parseMapArtCommand, placeStroke, strokeFrame, setMapArtPositionLock, type MapArtImage, type MapArtImageManifest, type MapArtStroke, type MapArtTarget, type MapArtText, type MapArtTextManifest } from "@/lib/tabletop-map-art";
import { EncounterRouteHttpError, verifyRequest } from "../encounter-route-support";
import { readPrivateTableAccess } from "../../private-table-access";

export const runtime = "nodejs";
type Context = { params: Promise<{ encounterId: string }> };
type Actor = NonNullable<Awaited<ReturnType<typeof verifyRequest>>>;

async function assertAccess(
  db: FirebaseFirestore.Firestore,
  transaction: FirebaseFirestore.Transaction,
  table: FirebaseFirestore.DocumentSnapshot,
  actor: Actor,
  write: boolean,
) {
  const data = table.data();
  if (data?.tabletop !== true || data.status !== "active") throw new EncounterRouteHttpError(404, "Mesa indisponível.");
  const privateAccess = await readPrivateTableAccess(db, transaction, data, actor.uid);
  if (privateAccess !== null) {
    if (privateAccess === "unavailable" || (write && privateAccess !== "owner-gm")) {
      throw new EncounterRouteHttpError(404, "Mesa indisponível.");
    }
    return;
  }
  if (!actor.isAdministrator && (write || !Array.isArray(data.participantUserIds) || !data.participantUserIds.includes(actor.uid))) {
    throw new EncounterRouteHttpError(403, "Você não tem acesso a esta ferramenta.");
  }
}

function failure(error: unknown) {
  if (error instanceof EncounterRouteHttpError) return NextResponse.json({ message: error.message }, { status: error.status });
  if (error instanceof AccountErasureWriteLocked) return NextResponse.json({ message: "Alterações na conta estão bloqueadas." }, { status: 409 });
  return NextResponse.json({ message: "As ferramentas do mapa estão indisponíveis." }, { status: 503 });
}

async function readBody(request: Request, limit: number) {
  const stream = request.body?.getReader();
  if (!stream) throw new EncounterRouteHttpError(400, "Arquivo ou comando ausente.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const next = await stream.read();
      if (next.done) break;
      total += next.value.byteLength;
      if (total > limit) {
        void stream.cancel().catch(() => undefined);
        throw new EncounterRouteHttpError(413, "O arquivo ou comando excede o limite.");
      }
      chunks.push(next.value);
    }
  } finally { stream.releaseLock(); }
  return Buffer.concat(chunks, total);
}

function currentObject<T extends { id: string; revision?: number }>(objects: T[], target: MapArtTarget) {
  const found = objects.find(({ id }) => id === target.id);
  if (!found || (found.revision ?? 0) !== target.revision) {
    throw new EncounterRouteHttpError(409, "Este elemento mudou. Selecione-o novamente.");
  }
  return found;
}

export async function GET(request: Request, { params }: Context) {
  const actor = await verifyRequest(request);
  if (!actor) return failure(new EncounterRouteHttpError(401, "Sessão inválida."));
  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const table = db.collection("encounters").doc(encounterId);
    const id = new URL(request.url).searchParams.get("id");
    if (!id || !/^[a-zA-Z0-9-]{1,80}$/.test(id)) throw new EncounterRouteHttpError(404, "Imagem não encontrada.");
    const art = table.collection("mapArt");
    const image = await db.runTransaction(async (transaction) => {
      await assertAccess(db, transaction, await transaction.get(table), actor, false);
      const metadata = (await transaction.get(art.doc("image"))).data() as MapArtImage | MapArtImageManifest | undefined;
      if (!artImages(metadata).some((entry) => entry.id === id)) return undefined;
      const file = (await transaction.get(art.doc("imageFile-" + id))).data();
      return file ?? (await transaction.get(art.doc("imageFile"))).data();
    }, { readOnly: true });
    if (!image || image.id !== id || !Buffer.isBuffer(image.bytes)) {
      throw new EncounterRouteHttpError(404, "Imagem do mapa não encontrada.");
    }
    return new Response(new Uint8Array(image.bytes), { headers: {
      "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request, { params }: Context) {
  const actor = await verifyRequest(request);
  if (!actor) return failure(new EncounterRouteHttpError(401, "Sessão inválida."));
  if (!actor.isAdministrator) return failure(new EncounterRouteHttpError(403, "Somente o mestre pode alterar o mapa."));
  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const table = db.collection("encounters").doc(encounterId);
    const art = table.collection("mapArt");
    const pointer = art.doc("pointer"), drawing = art.doc("drawing");
    const textInfo = art.doc("text");
    const imageFile = art.doc("imageFile"), imageInfo = art.doc("image");
    let textReceipt: MapArtText | undefined;
    const mime = request.headers.get("content-type")?.split(";")[0];
    if (mime === "image/jpeg" || mime === "image/png" || mime === "image/webp") {
      await db.runTransaction(async transaction =>
        assertAccess(db, transaction, await transaction.get(table), actor, true), { readOnly: true });
      const original = await readBody(request, maxMapImageBytes);
      let normalized;
      try {
        const image = sharp(original, { limitInputPixels: 16_777_216, failOn: "error" });
        const metadata = await image.metadata();
        if ("image/" + metadata.format !== mime || (metadata.pages ?? 1) !== 1) throw new Error("Unsupported image");
        normalized = await image.rotate().resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true })
          .webp({ quality: 78 }).toBuffer({ resolveWithObject: true });
      } catch { throw new EncounterRouteHttpError(400, "Escolha uma imagem JPEG, PNG ou WebP válida."); }
      if (normalized.data.byteLength > maxMapImageBytes) throw new EncounterRouteHttpError(413, "A imagem do mapa é grande demais.");
      const id = randomUUID();
      await db.runTransaction(async (transaction) => {
        await assertAccountNotUnderErasure(db, actor.uid, transaction);
        const snapshot = await transaction.get(table);
        await assertAccess(db, transaction, snapshot, actor, true);
        const audit = await prepareCanvasAudit(transaction, table, snapshot.data()!, actor.uid,
          "canvas-upload-image", [{ kind: "image", id }], request);
        const metadata = (await transaction.get(imageInfo)).data() as MapArtImage | MapArtImageManifest | undefined;
        const images = artImages(metadata);
        if (images.length >= maxMapImages) throw new EncounterRouteHttpError(409, "A mesa já atingiu o limite de imagens. Remova uma antes de adicionar outra.");
        const width = Math.min(24, 24 * normalized.info.width / normalized.info.height);
        transaction.set(art.doc("imageFile-" + id), { id, bytes: normalized.data });
        transaction.set(imageInfo, { images: [...images, {
          id, width: normalized.info.width, height: normalized.info.height, revision: 0,
          placement: { x: images.length, y: images.length, width },
        }] });
        audit?.markSecondaryWrite();
        audit?.finish();
      });
    } else {
      if (mime !== "application/json") throw new EncounterRouteHttpError(415, "Formato de arquivo não suportado.");
      const raw = await readBody(request, 12_288);
      let parsed: unknown;
      try { parsed = JSON.parse(raw.toString()); } catch { /* validation below */ }
      const command = parseMapArtCommand(parsed);
      if (!command) throw new EncounterRouteHttpError(400, "Comando de mapa inválido.");
      textReceipt = await db.runTransaction(async (transaction) => {
        await assertAccountNotUnderErasure(db, actor.uid, transaction);
        const snapshot = await transaction.get(table);
        await assertAccess(db, transaction, snapshot, actor, true);
        const objects = "target" in command ? [command.target]
          : command.type === "create-text" ? [{ kind: "text", id: command.id }]
          : command.type === "stroke" ? [{ kind: "stroke", id: command.stroke.id }] : [];
        const audit = command.type === "pointer" ? undefined
          : await prepareCanvasAudit(transaction, table, snapshot.data()!, actor.uid, "canvas-" + command.type, objects, request);
        const saveArt = (ref: FirebaseFirestore.DocumentReference, data: FirebaseFirestore.DocumentData, changed = true) => {
          transaction.set(ref, data);
          if (changed) audit?.markSecondaryWrite();
        };
        const apply = async (): Promise<MapArtText | undefined> => {
        if (command.type === "create-text" || ("target" in command && command.target.kind === "text")) {
          const manifest = (await transaction.get(textInfo)).data() as MapArtTextManifest | undefined;
          const texts = manifest?.texts ?? [];
          if (command.type === "create-text") {
            const now = Date.now();
            if (command.issuedAt !== undefined && (command.issuedAt < now - mapTextCreateLifetimeMs ||
              command.issuedAt > now + mapTextCreateFutureSkewMs)) {
              throw new EncounterRouteHttpError(409, "Esta tentativa de criar texto expirou. Abra um novo rascunho.");
            }
            const existing = texts.find(({ id }) => id === command.id);
            if (existing) {
              if (existing.text !== command.text || existing.anchor.x !== command.anchor.x ||
                existing.anchor.y !== command.anchor.y || !equalTabletopLabelStyle(existing.style, command.style)) {
                throw new EncounterRouteHttpError(409, "O texto já foi salvo com outro conteúdo. Copie seu rascunho e edite o texto no mapa.");
              }
              return existing;
            }
            const deleted = await transaction.get(art.doc("text-deleted-" + command.id));
            if (deleted.exists) throw new EncounterRouteHttpError(409, "Este texto já foi removido do mapa.");
            if (texts.length >= maxMapTexts) throw new EncounterRouteHttpError(409, "A mesa já atingiu o limite de textos. Remova um antes de adicionar outro.");
            const created: MapArtText = { id: command.id, text: command.text, anchor: command.anchor, revision: 0,
              ...(command.style ? { style: command.style } : {}), ...(command.presentation ? { presentation: command.presentation } : {}) };
            saveArt(textInfo, { texts: [...texts, created] });
            return created;
          }
          const current = currentObject(texts, command.target);
          if (command.type === "delete-object") {
            // Keep only the opaque identity for delayed/ambiguous create
            // retries. A retry must never restore an object another GM deleted.
            transaction.set(art.doc("text-deleted-" + current.id), {
              textDeletePurgeAt: new Date(Date.now() + 2 * (mapTextCreateLifetimeMs + mapTextCreateFutureSkewMs)),
            });
            saveArt(textInfo, { texts: texts.filter((entry) => entry !== current) });
            return;
          }
          let next = current;
          if (command.type === "edit-text") {
            if (current.positionLocked) throw new EncounterRouteHttpError(409, "Destrave este texto antes de editá-lo.");
            const style = command.style ?? current.style;
            if (current.text !== command.text || !equalTabletopLabelStyle(style, current.style)) {
              next = { ...current, text: command.text, revision: (current.revision ?? 0) + 1, ...(style ? { style } : {}) };
            }
          } else if (command.type === "set-object-position-lock") {
            next = setMapArtPositionLock(current, command.locked);
          } else if (command.type === "place-object") {
            const { x, y } = command.placement;
            if (!canPlaceMapArt(current, { x, y })) throw new EncounterRouteHttpError(409, "A posição deste elemento está travada.");
            if (current.anchor.x !== x || current.anchor.y !== y) {
              next = { ...current, anchor: { x, y }, revision: (current.revision ?? 0) + 1 };
            }
          }
          if (next !== current) saveArt(textInfo, { texts: texts.map((entry) => entry === current ? next : entry) });
          return command.type === "edit-text" ? next : undefined;
        }
        switch (command.type) {
          case "pointer": {
            const last = (await transaction.get(pointer)).data()?.expiresAt ?? 0;
            const now = Date.now();
            if (last - mapPointerLifetime + minMapPointerInterval > now) return;
            transaction.set(pointer, { ...command.point, expiresAt: now + mapPointerLifetime });
            return;
          }
          case "stroke": {
            const strokes = ((await transaction.get(drawing)).data()?.strokes ?? []) as MapArtStroke[];
            if (strokes.some(({ id }) => id === command.stroke.id)) return;
            if (strokes.length >= maxMapStrokes) throw new EncounterRouteHttpError(409, "Limpe os desenhos antes de adicionar mais traços.");
            saveArt(drawing, { strokes: [...strokes, command.stroke] });
            return;
          }
          case "clear-drawing": {
            if (audit && ((await transaction.get(drawing)).data()?.strokes?.length ?? 0) > 0) audit.markSecondaryWrite();
            transaction.delete(drawing);
            return;
          }
          case "remove-image": {
            // Old clients may remove their singleton but never erase the new image manifest.
            const data = (await transaction.get(imageInfo)).data();
            if (data && !("images" in data)) {
              transaction.delete(imageFile);
              transaction.delete(imageInfo);
              audit?.markSecondaryWrite();
            }
            return;
          }
          case "place-object":
          case "set-object-position-lock":
          case "delete-object": {
            if (command.target.kind === "stroke") {
              const strokes = ((await transaction.get(drawing)).data()?.strokes ?? []) as MapArtStroke[];
              const current = currentObject(strokes, command.target);
              if (command.type === "set-object-position-lock") {
                const updated = setMapArtPositionLock(current, command.locked);
                if (updated !== current) saveArt(drawing, { strokes: strokes.map((stroke) => stroke === current ? updated : stroke) });
                return;
              }
              if (command.type === "place-object" && !canPlaceMapArt(current, command.placement)) {
                throw new EncounterRouteHttpError(409, "A posição deste elemento está travada.");
              }
              const next = command.type === "place-object" ? placeStroke(current, command.placement) : null;
              if (command.type === "place-object" && !next) throw new EncounterRouteHttpError(400, "O desenho ficaria fora dos limites.");
              const prior = strokeFrame(current);
              const frame = next && strokeFrame(next);
              const changed = !frame || prior.x !== frame.x || prior.y !== frame.y || prior.width !== frame.width;
              saveArt(drawing, { strokes: strokes.flatMap((stroke) => stroke === current ? next ? [next] : [] : [stroke]) }, changed);
              return;
            }
            const images = artImages((await transaction.get(imageInfo)).data() as MapArtImage | MapArtImageManifest | undefined);
            const current = currentObject(images, command.target);
            if (command.type === "set-object-position-lock") {
              const updated = setMapArtPositionLock(current, command.locked);
              if (updated !== current) saveArt(imageInfo, { images: images.map((image) => image === current ? updated : image) });
              return;
            }
            if (command.type === "place-object") {
              if (!canPlaceMapArt(current, command.placement)) {
                throw new EncounterRouteHttpError(409, "A posição deste elemento está travada.");
              }
              const next = { ...current, placement: command.placement, revision: (current.revision ?? 0) + 1 };
              const frame = imageFrame(next);
              if (frame.x + frame.width > 4096 || frame.y + frame.height > 4096 || frame.height > 4096) {
                throw new EncounterRouteHttpError(400, "A imagem ficaria fora dos limites.");
              }
              const earlier = imageFrame(current);
              saveArt(imageInfo, { images: images.map((image) => image === current ? next : image) },
                earlier.x !== frame.x || earlier.y !== frame.y || earlier.width !== frame.width);
            } else {
              const legacy = (await transaction.get(imageFile)).data();
              if (legacy?.id === current.id) transaction.delete(imageFile);
              transaction.delete(art.doc("imageFile-" + current.id));
              saveArt(imageInfo, { images: images.filter((image) => image !== current) });
            }
            return;
          }
        }
        };
        const receipt = await apply();
        audit?.finish();
        return receipt;
      });
    }
    return NextResponse.json({ ok: true, ...(textReceipt ? { textReceipt } : {}) });
  } catch (error) { return failure(error); }
}
