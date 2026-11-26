import { NextResponse } from "next/server";
import { openEncounterArchive } from "@/lib/encounter-archive/archive";
import {
  archiveError,
  authorizeEncounterArchive,
  readEncounterArchiveBody,
} from "../encounter-archive-support";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const owner = await authorizeEncounterArchive(request);
  if (!owner) return archiveError("Usuário não autenticado", 401);
  const secret = process.env.ENCOUNTER_ARCHIVE_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32)
    return archiveError("Arquivo de encontros indisponível", 503);
  try {
    const result = openEncounterArchive(
      await readEncounterArchiveBody(request),
      owner,
      secret,
    );
    // Intentionally no repository mutation: files never grant campaign authority.
    return NextResponse.json(
      { mode: "detached", ...result },
      {
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  } catch {
    return archiveError(
      "Arquivo inválido, incompatível ou pertencente a outra conta",
      422,
    );
  }
}
