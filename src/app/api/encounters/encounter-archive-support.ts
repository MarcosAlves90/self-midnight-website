import { NextResponse } from "next/server";
import { verifyIdToken } from "@/lib/firebaseAdmin";
import { ENCOUNTER_ARCHIVE_LIMIT } from "@/lib/encounter-archive/archive";

export async function authorizeEncounterArchive(request: Request) {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  try {
    return (await verifyIdToken(token)).uid;
  } catch {
    return null;
  }
}

export function archiveError(message: string, status: number) {
  return NextResponse.json(
    { message },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

export async function readEncounterArchiveBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Arquivo obrigatório");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const result = await reader.read();
    if (result.done) break;
    size += result.value.byteLength;
    if (size > ENCOUNTER_ARCHIVE_LIMIT) {
      await reader.cancel();
      throw new Error("Arquivo excede o tamanho máximo");
    }
    chunks.push(result.value);
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(
    Buffer.concat(chunks),
  );
}
