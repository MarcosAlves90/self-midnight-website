import { prepareCombatAudit } from "../../combat-audit";
import type { Transaction } from "firebase-admin/firestore";
import { authorizeGmActiveTurnSheet, readGmTurnVersion } from "@/lib/tabletop-gm-active-sheet";
import { assertTableAccess } from "../../private-table-access";
import { reconcileArrayMaintenance } from "@/modules/encounter-session-state/application/reconcile-array-maintenance";
import { assertAccountNotUnderErasure, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import {
  assertEncounterMutationAllowed,
  InterposePendingError,
} from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { NextResponse } from "next/server";
import { captureEncounterArchiveOutcome } from "@/lib/encounter-archive/storage";
import { getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { getActiveEncounterParticipantIdForUser } from "@/modules/encounter-state";
import {
  applyEncounterArrayInput,
  listEncounterArrayOptions,
  parseEncounterArrayInput,
} from "@/modules/power-uses/domain/encounter-array-selection";
import {
  mapStoredEncounter,
  serializeEncounter,
} from "../../encounter-document";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export const runtime = "nodejs";
type Context = { params: Promise<{ encounterId: string }> };
class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
function actorFor(doc: EncounterDocument, uid: string) {
  const id = getActiveEncounterParticipantIdForUser(doc.state, uid);
  if (doc.status !== "active" || !doc.state.started || !doc.session || !id) {
    throw new HttpError(
      403,
      "Apenas o participante ativo pode acessar seus grupos dinâmicos.",
    );
  }
  const characterId = doc.state.participants[id]?.characterId;
  if (!characterId) throw new HttpError(409, "Ficha vinculada indisponível.");
  return { id, characterId, session: doc.session };
}
function reply(cause: unknown) {
  if (cause instanceof HttpError)
    return NextResponse.json(
      { message: cause.message },
      { status: cause.status },
    );
  console.error("[DynamicArrays]", cause);
  return NextResponse.json(
    { message: "Operação do grupo dinâmico indisponível." },
    { status: 500 },
  );
}
async function authorize(request: Request) {
  const token = /^Bearer (.+)$/i.exec(
    request.headers.get("Authorization") ?? "",
  )?.[1];
  if (!token) throw new HttpError(401, "Sessão inválida.");
  try {
    const actor = await verifyIdToken(token);
    return { uid: actor.uid, isAdministrator: actor.admin === true };
  } catch {
    throw new HttpError(401, "Sessão inválida.");
  }
}

export async function GET(request: Request, context: Context) {
  try {
    const user = await authorize(request);
    const { uid } = user;
    const failure = (status: number, message: string) => new HttpError(status, message);
    const gmTurnVersion = readGmTurnVersion(request, failure);
    const { encounterId } = await context.params;
    const db = getAdminDb();
    const ref = db.collection("encounters").doc(encounterId);
    const readOptions = async (tx?: Transaction) => {
      const stored = tx ? await tx.get(ref) : await ref.get();
      if (!stored.exists) throw failure(404, "Encontro não encontrado.");
      await assertTableAccess(db, tx, stored.data(), user, () => failure(404, "Encontro não encontrado."));
      const doc = mapStoredEncounter(stored.id, stored.data() ?? {});
      if (gmTurnVersion !== undefined && tx) {
        const scope = await authorizeGmActiveTurnSheet(db, tx, doc, user, gmTurnVersion, failure);
        return listEncounterArrayOptions(doc.state, scope.session, scope.participantId,
          mapFirestoreToCharacter(scope.sheet.id, scope.sheet.data() ?? {}), doc.version);
      }
      const actor = actorFor(doc, uid);
      const snapshot = await db.collection("users").doc(uid).collection("characters").doc(actor.characterId).get();
      if (!snapshot.exists) throw failure(404, "Ficha não encontrada.");
      const character = mapFirestoreToCharacter(snapshot.id, snapshot.data() ?? {});
      if (character.id !== actor.characterId || character.userId !== uid) throw failure(409, "Ficha vinculada inválida.");
      return listEncounterArrayOptions(doc.state, actor.session, actor.id, character, doc.version);
    };
    const options = gmTurnVersion === undefined ? await readOptions() : await db.runTransaction(readOptions, { readOnly: true });
    return NextResponse.json(options, { headers: { "Cache-Control": "private, no-store" } });
  } catch (cause) {
    return reply(cause);
  }
}

export async function POST(request: Request, context: Context) {
  try {
    const user = await authorize(request);
    const { uid } = user;
    const failure = (status: number, message: string) => new HttpError(status, message);
    const gmTurnVersion = readGmTurnVersion(request, failure);
    let input;
    try {
      input = parseEncounterArrayInput(await request.json());
    } catch {
      throw new HttpError(400, "Escolha de arranjo inválida.");
    }
    const { encounterId } = await context.params;
    const db = getAdminDb();
    const ref = db.collection("encounters").doc(encounterId);
    const updated = await db.runTransaction(async (tx) => {
      await assertAccountNotUnderErasure(db, uid, tx);
      const stored = await tx.get(ref);
      if (!stored.exists) throw new HttpError(404, "Encontro não encontrado.");
      await assertTableAccess(db, tx, stored.data(), user, () => new HttpError(404, "Encontro não encontrado."));
      const doc = mapStoredEncounter(stored.id, stored.data() ?? {});
      await assertAccountsNotUnderErasure(db, doc.participantUserIds, tx);
      const scope = gmTurnVersion === undefined ? undefined
        : await authorizeGmActiveTurnSheet(db, tx, doc, user, gmTurnVersion, failure);
      const actor = scope ? { id: scope.participantId, characterId: scope.sheet.id, session: scope.session } : actorFor(doc, uid);
      assertEncounterMutationAllowed(doc.state);
      if (doc.version !== input.encounterVersion)
        throw new HttpError(
          409,
          "O encontro mudou. Recarregue antes de alocar novamente.",
        );
      const snapshot = scope?.sheet ?? await tx.get(
        db
          .collection("users")
          .doc(uid)
          .collection("characters")
          .doc(actor.characterId),
      );
      if (!snapshot.exists) throw new HttpError(404, "Ficha não encontrada.");
      const character = mapFirestoreToCharacter(
        snapshot.id,
        snapshot.data() ?? {},
      );
      if (character.id !== actor.characterId || character.userId !== (scope?.ownerId ?? uid))
        throw new HttpError(409, "Ficha vinculada inválida.");
      let state;
      try {
        state = applyEncounterArrayInput(doc.state, actor.session, actor.id, character, input);
      } catch (cause) {
        throw new HttpError(
          400,
          cause instanceof Error ? cause.message : "Alocação inválida.",
        );
      }
      if (state === doc.state) return serializeEncounter(doc);
      const audit = await prepareCombatAudit(tx, ref, doc, stored.data() ?? {}, user,
        "mode" in input ? "select-static-array" : "allocate-dynamic-array", request, { ...input, actorId: actor.id }, failure);
      const session = reconcileArrayMaintenance(doc.state, state, actor.session, actor.id, character, input.arrayId);
      const patch = { state, ...(session === actor.session ? {} : { session }),
        version: doc.version + 1, updatedAt: new Date() };
      const next = { ...doc, ...patch };
      await captureEncounterArchiveOutcome(
        db,
        tx,
        doc,
        next,
        uid,
        "mode" in input ? "select-static-array" : "allocate-dynamic-array",
      );
      audit.record(patch);
      tx.update(ref, patch);
      return serializeEncounter(next);
    });
    return NextResponse.json({ encounter: updated });
  } catch (cause) {
    if (cause instanceof InterposePendingError) {
      return NextResponse.json({ message: cause.message }, { status: 409 });
    }
    return reply(cause);
  }
}
