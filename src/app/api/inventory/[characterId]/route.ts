import { NextResponse } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebaseAdmin";
import {
  InventoryWriteError,
  parseInventoryMutation,
  parseEquipmentGroupWrite,
  writeInventoryEquipmentGroup,
  readInventoryMedia,
  writeInventoryItem,
} from "@/lib/inventory-item-write";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ characterId: string }> },
) {
  const token = request.headers.get("Authorization");
  if (!token || !/^Bearer [^\s]+$/.test(token))
    return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });
  const decoded = await getAdminAuth()
    .verifyIdToken(token.slice(7), true)
    .catch(() => undefined);
  if (!decoded)
    return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });
  try {
    const text = await request.text();
    if (text.length > 131072)
      return NextResponse.json(
        { error: "Dados do item muito grandes." },
        { status: 413 },
      );
    const data: unknown = JSON.parse(text);
    if (!data || typeof data !== "object" || Array.isArray(data))
      throw new InventoryWriteError(400, "Dados do item inválidos.");
    const { ownerId, baseVersion, mutation, groupEdit } = data as Record<string, unknown>;
    if (typeof ownerId !== "string" || typeof baseVersion !== "number")
      throw new InventoryWriteError(400, "Ficha ou versão inválida.");
    const { characterId } = await params;
    if (groupEdit !== undefined && mutation !== undefined)
      throw new InventoryWriteError(400, "Confirme o grupo separadamente.");
    const actor = { uid: decoded.uid, admin: decoded.admin === true };
    const result = groupEdit !== undefined
      ? await writeInventoryEquipmentGroup(
          getAdminDb(), actor, ownerId, characterId, baseVersion, parseEquipmentGroupWrite(groupEdit),
        )
      : await writeInventoryItem(
          getAdminDb(), actor, ownerId, characterId, baseVersion, parseInventoryMutation(mutation),
        );
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof InventoryWriteError)
      return NextResponse.json(
        { error: error.message, ...(error.code ? { code: error.code } : {}),
          ...(error.diagnosis ? { diagnosis: error.diagnosis } : {}) },
        { status: error.status },
      );
    if (error instanceof SyntaxError)
      return NextResponse.json(
        { error: "Dados do item inválidos." },
        { status: 400 },
      );
    return NextResponse.json(
      { error: "Não foi possível salvar o inventário." },
      { status: 503 },
    );
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ characterId: string }> },
) {
  const token = request.headers.get("Authorization");
  if (!token || !/^Bearer [^\s]+$/.test(token))
    return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });
  const decoded = await getAdminAuth()
    .verifyIdToken(token.slice(7), true)
    .catch(() => undefined);
  if (!decoded)
    return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });
  try {
    const { characterId } = await params;
    const ownerId = new URL(request.url).searchParams.get("ownerId");
    if (!ownerId) throw new InventoryWriteError(400, "Ficha inválida.");
    const result = await readInventoryMedia(
      getAdminDb(),
      { uid: decoded.uid, admin: decoded.admin === true },
      ownerId,
      characterId,
    );
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store, private" },
    });
  } catch (error) {
    const status = error instanceof InventoryWriteError ? error.status : 503;
    return NextResponse.json(
      {
        error:
          status === 503 ? "Imagens indisponíveis." : "Ficha indisponível.",
      },
      { status },
    );
  }
}
