import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { assertAccountNotUnderErasure, AccountErasureWriteLocked } from "@/lib/account-erasure-write-guard";
import { mapPointerLifetime, maxMapImageBytes, maxMapStrokes, minMapPointerInterval, parseMapArtCommand, type MapArtStroke } from "@/lib/tabletop-map-art";
import { EncounterRouteHttpError, verifyRequest } from "../encounter-route-support";

export const runtime = "nodejs";
type Context = { params: Promise<{ encounterId: string }> };
type Actor = NonNullable<Awaited<ReturnType<typeof verifyRequest>>>;

function assertAccess(table: FirebaseFirestore.DocumentSnapshot, actor: Actor, write: boolean) {
  const data = table.data();
  if (data?.tabletop !== true || data.status !== "active") throw new EncounterRouteHttpError(404, "Mesa indisponível.");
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

export async function GET(request: Request, { params }: Context) {
  const actor = await verifyRequest(request);
  if (!actor) return failure(new EncounterRouteHttpError(401, "Sessão inválida."));
  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const table = db.collection("encounters").doc(encounterId);
    const image = await db.runTransaction(async (transaction) => {
      assertAccess(await transaction.get(table), actor, false);
      return (await transaction.get(table.collection("mapArt").doc("imageFile"))).data();
    }, { readOnly: true });
    if (!image || image.id !== new URL(request.url).searchParams.get("id") || !Buffer.isBuffer(image.bytes)) {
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
    const imageFile = art.doc("imageFile"), imageInfo = art.doc("image");
    const mime = request.headers.get("content-type")?.split(";")[0];
    if (mime === "image/jpeg" || mime === "image/png" || mime === "image/webp") {
      assertAccess(await table.get(), actor, true);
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
        assertAccess(await transaction.get(table), actor, true);
        transaction.set(imageFile, { id, bytes: normalized.data });
        transaction.set(imageInfo, { id, width: normalized.info.width, height: normalized.info.height });
      });
    } else {
      if (mime !== "application/json") throw new EncounterRouteHttpError(415, "Formato de arquivo não suportado.");
      const raw = await readBody(request, 12_288);
      let parsed: unknown;
      try { parsed = JSON.parse(raw.toString()); } catch { /* validation below */ }
      const command = parseMapArtCommand(parsed);
      if (!command) throw new EncounterRouteHttpError(400, "Comando de mapa inválido.");
      await db.runTransaction(async (transaction) => {
        await assertAccountNotUnderErasure(db, actor.uid, transaction);
        assertAccess(await transaction.get(table), actor, true);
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
            transaction.set(drawing, { strokes: [...strokes, command.stroke] });
            return;
          }
          case "clear-drawing": transaction.delete(drawing); return;
          case "remove-image": transaction.delete(imageFile); transaction.delete(imageInfo); return;
        }
      });
    }
    return NextResponse.json({ ok: true });
  } catch (error) { return failure(error); }
}
