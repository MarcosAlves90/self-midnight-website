import { FieldPath } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { assertAccountNotUnderErasure, AccountErasureWriteLocked } from "@/lib/account-erasure-write-guard";
import { appearanceEditTag } from "@/lib/appearance-edit-tag";
import { getAdminAuth, getAdminDb } from "@/lib/firebaseAdmin";
import { readStoredAppearance } from "@/modules/character-card-appearance/domain/appearance-change";
import { appearanceSheetGeneration } from "@/modules/character-card-appearance/domain/appearance-generation";
import { CARD_APPEARANCE_FIELD, PRIVATE_CHARACTER_APPEARANCES } from "@/modules/character-card-appearance/domain/appearance-storage-field";

export const runtime = "nodejs";
const MAX_IDS = 24;

function reply(value: Record<string, unknown>, status: number) {
  return NextResponse.json(value, { status, headers: { "Cache-Control": "no-store, private" } });
}

/** Owner-only bounded batch. Generic sheet readers cannot fetch stored templates. */
export async function GET(request: Request) {
  const credential = request.headers.get("Authorization");
  if (!credential || !/^Bearer [^\s]+$/.test(credential)) return reply({ error: "Sessão inválida." }, 401);
  try {
    const actor = await getAdminAuth().verifyIdToken(credential.slice(7), true).catch(() => undefined);
    if (!actor?.uid || actor.uid.includes("/") || actor.uid === "." || actor.uid === "..") {
      return reply({ error: "Sessão inválida." }, 401);
    }
    const ids = new URL(request.url).searchParams.getAll("id");
    if (ids.length > MAX_IDS || ids.some((id) => !/^[a-z0-9_-]{1,200}$/i.test(id))) return reply({ error: "Fichas inválidas." }, 400);
    if (!ids.length) return reply({ appearances: [], revisions: [] }, 200);
    const unique = Array.from(new Set(ids));
    const db = getAdminDb();
    const sheets = db.collection("users").doc(actor.uid).collection("characters").where(FieldPath.documentId(), "in", unique);
    const configs = db.collection(PRIVATE_CHARACTER_APPEARANCES).doc(actor.uid).collection("sheets").where(FieldPath.documentId(), "in", unique);
    const result = await db.runTransaction(async (tx) => {
      await assertAccountNotUnderErasure(db, actor.uid, tx);
      const [owned, stored] = await Promise.all([tx.get(sheets), tx.get(configs)]);
      const records = new Map(stored.docs.map((doc) => [doc.id, doc.data()]));
      const revisions: Array<{ id: string; version: number; editTag: string }> = [];
      const appearances = owned.docs.flatMap((sheet) => {
        const version: unknown = sheet.get("version");
        const generation = appearanceSheetGeneration(sheet.createTime);
        if (sheet.get("userId") !== actor.uid || typeof version !== "number" ||
            !Number.isSafeInteger(version) || version < 1 || !generation) return [];
        revisions.push({ id: sheet.id, version, editTag: appearanceEditTag(actor.uid, sheet.id, generation, version) });
        const config = records.get(sheet.id);
        const appearance = config?.generation === generation ? readStoredAppearance(config[CARD_APPEARANCE_FIELD]) : undefined;
        return appearance ? [{ id: sheet.id, version, appearance }] : [];
      });
      return { appearances, revisions };
    });
    return reply(result, 200);
  } catch (error) {
    if (error instanceof AccountErasureWriteLocked) return reply({ error: "A conta está em processo de exclusão." }, 423);
    return reply({ error: "Não foi possível carregar os cartões." }, 503);
  }
}
