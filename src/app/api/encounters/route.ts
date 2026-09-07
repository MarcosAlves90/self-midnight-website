import { NextResponse } from "next/server";
import { getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";
import {
  createEncounterDocument,
  type EncounterDocument,
} from "@/services/repository/encounter-repo";
import { parseCreateEncounterInput } from "./encounter-api";

export const runtime = "nodejs";

interface VerifiedRequestUser {
  uid: string;
  isAdministrator: boolean;
}

async function verifyRequest(
  request: Request,
): Promise<VerifiedRequestUser | null> {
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

function serializeEncounter(document: EncounterDocument) {
  return {
    ...document,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
  };
}

export async function POST(request: Request) {
  const user = await verifyRequest(request);
  if (!user) {
    return NextResponse.json(
      { message: "Usuário não autenticado" },
      { status: 401 },
    );
  }
  if (!user.isAdministrator) {
    return NextResponse.json(
      { message: "Somente administradores podem criar encontros" },
      { status: 403 },
    );
  }

  let input;
  try {
    input = parseCreateEncounterInput(await request.json());
  } catch (cause) {
    return NextResponse.json(
      { message: cause instanceof Error ? cause.message : "Entrada inválida" },
      { status: 400 },
    );
  }

  try {
    const db = getAdminDb();
    const userSnapshots = await Promise.all(
      input.participants.map((participant) =>
        db.collection("users").doc(participant.userId).get(),
      ),
    );
    if (userSnapshots.some((snapshot) => !snapshot.exists)) {
      return NextResponse.json(
        { message: "Todos os participantes devem ser usuários existentes" },
        { status: 400 },
      );
    }

    const reference = db.collection("encounters").doc();
    const document = createEncounterDocument(input, reference.id, user.uid);
    await reference.create(document);

    return NextResponse.json(
      { encounter: serializeEncounter(document) },
      { status: 201 },
    );
  } catch (cause) {
    console.error("[EncounterAPI] create failed", cause);
    return NextResponse.json(
      { message: "Não foi possível criar o encontro" },
      { status: 500 },
    );
  }
}
