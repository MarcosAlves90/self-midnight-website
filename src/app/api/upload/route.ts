import { NextResponse } from "next/server";
import { deleteImage, uploadImage } from "@/lib/cloudinary.server";
import { getAdminAuth, getAdminDb } from "@/lib/firebaseAdmin";
import type { AccountMediaScope } from "@/lib/account-erasure-media";
import {
  AccountMediaLockedError,
  claimMediaDeletion,
  finalizeMediaUpload,
  reserveMediaUpload,
  quarantineMediaUploadIdentity,
} from "@/lib/account-erasure-media-store";

export const runtime = "nodejs";

const imageSize = 5 * 1024 * 1024;
const encodedSize = Math.ceil(imageSize / 3) * 4;
const dataImage = /^data:image\/(?:jpeg|png|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const folders: Readonly<Record<string, AccountMediaScope>> = {
  "midnight-blue/avatars": "avatar",
  "midnight-blue/characters": "character",
  "midnight-blue/inventory": "inventory-item",
  "midnight-blue/powers": "shared-power",
};

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

async function identity(request: Request) {
  const proof = request.headers.get("Authorization");
  if (!proof || !/^Bearer [^\s]+$/.test(proof)) return undefined;
  try {
    const decoded = await getAdminAuth().verifyIdToken(proof.slice(7), true);
    return decoded.uid;
  } catch {
    return undefined;
  }
}

async function objectBody(request: Request) {
  const value: unknown = await request.json().catch(() => null);
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

export async function POST(request: Request) {
  const uid = await identity(request);
  if (!uid) return fail("Sessão inválida ou expirada.", 401);
  const body = await objectBody(request);
  const image = body?.image;
  const folder = body?.folder;
  const scope = typeof folder === "string" && Object.prototype.hasOwnProperty.call(folders, folder)
    ? folders[folder]
    : undefined;
  if (typeof image !== "string" || !scope || image.length > encodedSize + 32 || !dataImage.test(image)) {
    return fail("Envie uma imagem JPEG, PNG, GIF ou WebP de até 5 MB.", 400);
  }
  const encoded = image.slice(image.indexOf(",") + 1);
  if (encoded.length % 4 !== 0 || Buffer.from(encoded, "base64").byteLength > imageSize) {
    return fail("Imagem inválida ou maior que 5 MB.", 400);
  }

  try {
    const db = getAdminDb();
    const reservation = await reserveMediaUpload(db, uid, scope);
    // Compatibility: legacy callers may send public_id, but it never selects an asset.
    const result = await uploadImage(image, { public_id: reservation.publicId, overwrite: false, async: false, timeout: 20000 });
    if (result.public_id !== reservation.publicId) {
      await quarantineMediaUploadIdentity(db, uid, reservation);
      return fail("Não foi possível registrar o arquivo com segurança.", 503);
    }
    await finalizeMediaUpload(db, uid, reservation, result.secure_url || result.url);
    return NextResponse.json({
      ok: true,
      result: {
        public_id: result.public_id,
        secure_url: result.secure_url || result.url,
        width: result.width,
        height: result.height,
        format: result.format,
        resource_type: result.resource_type,
      },
    });
  } catch (reason) {
    if (reason instanceof AccountMediaLockedError) return fail("Alterações na conta estão bloqueadas.", 409);
    return fail("O envio da imagem está indisponível.", 503);
  }
}

export async function DELETE(request: Request) {
  const uid = await identity(request);
  if (!uid) return fail("Sessão inválida ou expirada.", 401);
  const body = await objectBody(request);
  const publicId = body?.public_id;
  if (typeof publicId !== "string") return fail("Identificador de imagem inválido.", 400);
  try {
    const owned = body?.inventoryOnly === true
      ? await claimMediaDeletion(getAdminDb(), uid, publicId, "inventory-item")
      : await claimMediaDeletion(getAdminDb(), uid, publicId);
    if (!owned) return fail("Imagem não encontrada nesta conta.", 404);
    await deleteImage(publicId);
    await owned.ref.delete();
    return NextResponse.json({ ok: true });
  } catch (reason) {
    if (reason instanceof AccountMediaLockedError) return fail("Alterações na conta estão bloqueadas.", 409);
    return fail("A remoção da imagem está indisponível.", 503);
  }
}
