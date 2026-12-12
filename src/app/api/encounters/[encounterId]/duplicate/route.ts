import { recordTabletopCreation } from "../../tabletop-audit-journal";
import { assertTableAccess } from "../../private-table-access";
import { ACCOUNT_PRIVILEGE_MUTATIONS_COLLECTION } from "@/lib/account-erasure-write-guard";
import { provenTabletopPlayerIds } from "@/lib/tabletop-membership";
import { NextResponse } from "next/server";
import { getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";
import {
  canManageEncounter,
  duplicateEncounterDocument,
  type EncounterDocument,
} from "@/services/repository/encounter-repo";
import { parseDuplicateEncounterInput } from "../../encounter-api";
import {
  mapStoredEncounter,
  serializeEncounter,
} from "../../encounter-document";

export const runtime = "nodejs";

class CloneTableError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}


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
    const reference = db.collection("encounters").doc();
    const duplicate = await db.runTransaction(async (transaction): Promise<EncounterDocument> => {
      const sourceSnapshot = await transaction.get(sourceReference);
      if (!sourceSnapshot.exists) throw new CloneTableError(404, "Mesa não encontrada.");
      await assertTableAccess(db, transaction, sourceSnapshot.data(), user, () => new CloneTableError(404, "Mesa não encontrada."));
      const source = mapStoredEncounter(sourceSnapshot.id, sourceSnapshot.data() as Record<string, unknown>);
      if (source.tabletop !== true) throw new CloneTableError(404, "Mesa não encontrada.");
      if (!canManageEncounter(source, user.uid, user.isAdministrator))
        throw new CloneTableError(403, "Somente o mestre pode clonar a mesa.");
      if (source.status !== "active") throw new CloneTableError(409, "Esta mesa não está disponível para clonar.");
      const copy = duplicateEncounterDocument(source, reference.id, input);
      if (copy.participantUserIds.length > 0) {
        const transitions = await transaction.getAll(...copy.participantUserIds.map((uid) =>
          db.collection(ACCOUNT_PRIVILEGE_MUTATIONS_COLLECTION).doc(uid)));
        if (transitions.some((transition) => transition.exists))
          throw new CloneTableError(409, "Uma conta da mesa está sendo atualizada. Tente clonar novamente.");
      }
      transaction.create(reference, {
        ...copy, verifiedPlayerMemberIds: provenTabletopPlayerIds(sourceSnapshot.data()!),
      });
      recordTabletopCreation(transaction, reference, copy, user.uid, "duplicate-table");
      return copy;
    });

    return NextResponse.json(
      { encounter: serializeEncounter(duplicate) },
      {
        status: 201,
      },
    );
  } catch (cause) {
    if (cause instanceof CloneTableError) return NextResponse.json({ message: cause.message }, { status: cause.status });
    console.error("[EncounterAPI] duplicate failed", cause);
    return NextResponse.json(
      { message: "Não foi possível duplicar o mapa" },
      { status: 500 },
    );
  }
}
