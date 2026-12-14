import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { AccountErasureWriteLocked, assertAccountNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { appearanceEditTag, APPEARANCE_EDIT_TAG_PATTERN } from "@/lib/appearance-edit-tag";
import { getAdminAuth, getAdminDb } from "@/lib/firebaseAdmin";
import { CARD_APPEARANCE_FIELD, PRIVATE_CHARACTER_APPEARANCES } from "@/modules/character-card-appearance/domain/appearance-storage-field";
import { appearanceSheetGeneration } from "@/modules/character-card-appearance/domain/appearance-generation";
import { decideAppearanceChange } from "@/modules/character-card-appearance/domain/appearance-change";
import { readCardTemplateBody } from "@/modules/character-card-appearance/domain/card-template-body";

export const runtime = "nodejs";
type Params = { params: Promise<{ characterId: string }> };

function reply(value: Record<string, unknown>, status: number) {
  return NextResponse.json(value, { status, headers: { "Cache-Control": "no-store, private" } });
}

async function writeAppearance(request: Request, { params }: Params, reset: boolean) {
  const credential = request.headers.get("Authorization");
  if (!credential || !/^Bearer [^\s]+$/.test(credential)) {
    return reply({ error: "Sessão inválida." }, 401);
  }

  try {
    const actor = await getAdminAuth().verifyIdToken(credential.slice(7), true).catch(() => undefined);
    if (!actor || !actor.uid || actor.uid.includes("/") || actor.uid === "." || actor.uid === "..") {
      return reply({ error: "Sessão inválida." }, 401);
    }
    const { characterId } = await params;
    if (!/^[a-z0-9_-]{1,200}$/i.test(characterId)) return reply({ error: "Ficha indisponível." }, 404);
    const tag = request.headers.get("If-Match");
    if (tag === null) return reply({ error: "Confirme a versão da ficha." }, 428);
    if (!APPEARANCE_EDIT_TAG_PATTERN.test(tag)) return reply({ error: "Versão inválida." }, 400);

    let submission: string | null = null;
    if (reset) {
      if (request.body) return reply({ error: "Restaure sem enviar um modelo." }, 400);
    } else {
      if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
        return reply({ error: "Envie um modelo JSON." }, 415);
      }
      const body = await readCardTemplateBody(request.body, request.headers.get("Content-Length"));
      if (!body.ok) return reply({ error: "Tamanho ou conteúdo do modelo inválido." }, body.status);
      submission = body.text;
    }

    const db = getAdminDb();
    const ref = db.collection("users").doc(actor.uid).collection("characters").doc(characterId);
    // Do not place template text in the sheet document: the generic
    // administrative sheet reader is broader than appearance authorization.
    const privateRef = db.collection(PRIVATE_CHARACTER_APPEARANCES).doc(actor.uid).collection("sheets").doc(characterId);
    const result = await db.runTransaction(async (tx) => {
      // Both the ownership and erasure guard are checked on the write snapshot.
      await assertAccountNotUnderErasure(db, actor.uid, tx);
      const snapshot = await tx.get(ref);
      const current = snapshot.data();
      const generation = appearanceSheetGeneration(snapshot.createTime);
      if (!current || current.userId !== actor.uid || !generation || typeof current.version !== "number" ||
          !Number.isSafeInteger(current.version) || current.version < 1) return { kind: "unavailable" as const };
      if (tag !== appearanceEditTag(actor.uid, characterId, generation, current.version)) {
        return { kind: "conflict" as const, version: current.version };
      }
      const privateSnapshot = await tx.get(privateRef);
      const stored = privateSnapshot.data();
      const decision = decideAppearanceChange({
        userId: current.userId,
        version: current.version,
        cardAppearance: stored?.generation === generation ? stored[CARD_APPEARANCE_FIELD] : undefined,
      }, actor.uid, current.version, submission);
      if (decision.kind === "set" || decision.kind === "reset") {
        if (decision.kind === "set") tx.set(privateRef, { generation, [CARD_APPEARANCE_FIELD]: decision.value });
        else tx.delete(privateRef);
        tx.update(ref, { version: decision.nextVersion, updatedAt: FieldValue.serverTimestamp() });
        return { kind: "committed" as const, version: decision.nextVersion, editTag: appearanceEditTag(actor.uid, characterId, generation, decision.nextVersion) };
      }
      return decision;
    });

    switch (result.kind) {
      case "unavailable": return reply({ error: "Ficha indisponível." }, 404);
      case "invalidRevision": return reply({ error: "Versão inválida." }, 400);
      case "conflict": return reply({ error: "A ficha mudou. Recarregue a versão sem descartar seu rascunho.", version: result.version }, 412);
      case "invalid": return reply({ error: "Modelo inválido.", issue: result.issue }, 422);
      case "unchanged": return reply({ version: result.version, editTag: tag }, 200);
      case "committed": return reply({ version: result.version, editTag: result.editTag }, 200);
    }
  } catch (error) {
    if (error instanceof AccountErasureWriteLocked) return reply({ error: "A conta está em processo de exclusão." }, 423);
    return reply({ error: "Não foi possível atualizar o cartão." }, 503);
  }
}

export function PUT(request: Request, params: Params) {
  return writeAppearance(request, params, false);
}

export function DELETE(request: Request, params: Params) {
  return writeAppearance(request, params, true);
}
