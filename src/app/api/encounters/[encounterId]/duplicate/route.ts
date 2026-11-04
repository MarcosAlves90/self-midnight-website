import { NextResponse } from "next/server";
import { getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";
import {
  duplicateEncounterDocument,
  type EncounterDocument,
} from "@/services/repository/encounter-repo";
import { parseDuplicateEncounterInput } from "../../encounter-api";
import {
  mapStoredEncounter,
  serializeEncounter,
} from "../../encounter-document";

export const runtime = "nodejs";

async function verifyRequest(request: Request) {
  const header = request.headers.get("Authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  if (!token) return null;

  try {
    const decoded = await verifyIdToken(token);
    return { uid: decoded.uid, isAdministrator: decoded.admin === true };
  } catch {
    return null;
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ encounterId: string }> },
) {
  const user = await verifyRequest(request);
  if (!user) {
    return NextResponse.json(
      { message: "Usuário não autenticado" },
      { status: 401 },
    );
  }
  if (!user.isAdministrator) {
    return NextResponse.json(
      { message: "Somente administradores podem duplicar mapas" },
      { status: 403 },
    );
  }

  let input;
  try {
    input = parseDuplicateEncounterInput(await request.json());
  } catch (cause) {
    return NextResponse.json(
      { message: cause instanceof Error ? cause.message : "Entrada inválida" },
      { status: 400 },
    );
  }

  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const sourceReference = db.collection("encounters").doc(encounterId);
    const sourceSnapshot = await sourceReference.get();
    if (!sourceSnapshot.exists) {
      return NextResponse.json(
        { message: "Encontro não encontrado" },
        { status: 404 },
      );
    }

    const source = mapStoredEncounter(
      sourceSnapshot.id,
      sourceSnapshot.data() as Record<string, unknown>,
    );
    if (source.adminId !== user.uid) {
      return NextResponse.json(
        { message: "Somente o administrador do mapa pode duplicá-lo" },
        { status: 403 },
      );
    }

    const reference = db.collection("encounters").doc();
    const duplicate: EncounterDocument = duplicateEncounterDocument(
      source,
      reference.id,
      input,
    );
    await reference.create(duplicate);

    return NextResponse.json(
      { encounter: serializeEncounter(duplicate) },
      {
        status: 201,
      },
    );
  } catch (cause) {
    console.error("[EncounterAPI] duplicate failed", cause);
    return NextResponse.json(
      { message: "Não foi possível duplicar o mapa" },
      { status: 500 },
    );
  }
}
