import { allowsPrivateTableAccess } from "../../private-table-access";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { openEncounterArchive } from "@/lib/encounter-archive/archive";
import { exportCurrentEncounterArchive } from "@/lib/encounter-archive/storage";
import { mapStoredEncounter } from "../../encounter-document";
import {
  archiveError,
  authorizeEncounterArchive,
} from "../../encounter-archive-support";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ encounterId: string }> },
) {
  const owner = await authorizeEncounterArchive(request);
  if (!owner) return archiveError("Usuário não autenticado", 401);
  const secret = process.env.ENCOUNTER_ARCHIVE_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32)
    return archiveError("Arquivo de encontros indisponível", 503);

  try {
    const { encounterId } = await params;
    if (!encounterId || encounterId.includes("/"))
      return archiveError("Encontro não encontrado", 404);
    const db = getAdminDb();
    const snapshot = await db.collection("encounters").doc(encounterId).get();
    const raw = snapshot.data();
    if (!snapshot.exists || !raw || raw.adminId !== owner)
      return archiveError("Encontro não encontrado", 404);
    if (!await allowsPrivateTableAccess(db, undefined, raw, { uid: owner }, true)) return archiveError("Encontro não encontrado", 404);
    const document = mapStoredEncounter(snapshot.id, raw);
    let content: string;
    let characterIds: Set<string>;
    try {
      content = await exportCurrentEncounterArchive(
        db,
        document,
        owner,
        secret,
      );
      const { archive } = openEncounterArchive(content, owner, secret);
      const frames = [
        archive.checkpoint,
        ...archive.events.map((event) => event.frame),
      ];
      characterIds = new Set(
        frames.flatMap((frame) =>
          Object.values(
            frame.state.participants as Record<
              string,
              { characterId?: string }
            >,
          ).flatMap((participant) =>
            participant.characterId ? [participant.characterId] : [],
          ),
        ),
      );
    } catch {
      return archiveError(
        "O encontro contém referências não autorizadas ou não portáveis",
        422,
      );
    }
    for (const characterId of characterIds) {
      // IDs have already been checked by the portable contract.
      const character = await db
        .collection("users")
        .doc(owner)
        .collection("characters")
        .doc(characterId)
        .get();
      if (!character.exists)
        return archiveError(
          "O encontro contém uma ficha não encontrada nesta conta",
          422,
        );
    }
    return new Response(content, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="midnight-encounter-archive.json"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (cause) {
    console.error("[EncounterArchiveAPI] export failed", cause);
    return archiveError("Não foi possível exportar o encontro", 500);
  }
}
