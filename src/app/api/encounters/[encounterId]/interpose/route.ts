import { assertPrivateTableAccess } from "../../private-table-access";
import { settleHostedEnhancedTraitSession } from "../../hosted-enhanced-traits";
import { settleHostedImmortality } from "../../hosted-immortality";
import { createRetryStableD20 } from "@/modules/check-resolution/application/retry-stable-d20";
import { assertAccountNotUnderErasure, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import {
  assertEncounterMutationAllowed,
  InterposePendingError,
} from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { NextResponse } from "next/server";
import { getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import {
  authorizeInterposeCommand,
  configureInterpose,
  finishInterposeWindow,
  getInterposeResolutionTarget,
  parseInterposeCommand,
} from "@/modules/encounter-session-state/application/interpose-damage";
import {
  mapStoredEncounter,
  serializeEncounter,
} from "../../encounter-document";
import { prepareEncounterArchiveCapture } from "@/lib/encounter-archive/storage";

export const runtime = "nodejs";
class InterposeHttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ encounterId: string }> },
) {
  const token = /^Bearer (.+)$/i.exec(
    request.headers.get("Authorization") ?? "",
  )?.[1];
  const user = token ? await verifyIdToken(token).catch(() => null) : null;
  if (!user)
    return NextResponse.json({ message: "Sessão inválida." }, { status: 401 });
  let command;
  try {
    command = parseInterposeCommand(await request.json());
  } catch (cause) {
    return NextResponse.json(
      { message: cause instanceof Error ? cause.message : "Comando inválido." },
      { status: 400 },
    );
  }
  try {
    const { encounterId } = await context.params;
    const db = getAdminDb();
    const ref = db.collection("encounters").doc(encounterId);
    const rollForAttempt = createRetryStableD20();
    const result = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, user.uid, transaction);
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists)
        throw new InterposeHttpError(404, "Encontro não encontrado.");
      await assertPrivateTableAccess(db, transaction, snapshot.data(), { uid: user.uid, isAdministrator: user.admin === true }, () => new InterposeHttpError(404, "Encontro não encontrado."));
      const current = mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
      await assertAccountsNotUnderErasure(db, current.participantUserIds, transaction);
      if (current.status !== "active" || !current.session || current.state.standaloneAdventure?.paused)
        throw new InterposeHttpError(409, "Encontro indisponível.");
      const gm = user.admin === true && (current.tabletop === true || current.adminId === user.uid);
      try {
        authorizeInterposeCommand(current.state, command, user.uid, gm);
      } catch (cause) {
        throw new InterposeHttpError(
          403,
          cause instanceof Error ? cause.message : "Ação não autorizada.",
        );
      }
      if (current.version !== command.version)
        throw new InterposeHttpError(
          409,
          "O encontro mudou. Recarregue para responder.",
        );
      if (command.command === "configure") {
        assertEncounterMutationAllowed(current.state);
      }
      current.session = await settleHostedEnhancedTraitSession(db, transaction, current, current.session);
      let resolved;
      let captureArchive;
      try {
        if (command.command === "configure") {
          resolved = {
            state: configureInterpose(current.state, command),
            session: current.session,
          };
        } else {
          const { targetId } = getInterposeResolutionTarget(
            current.state,
            current.session,
            command,
          );
          const target = current.state.participants[targetId];
          if (!target?.characterId)
            throw new Error("Alvo vinculado indisponível.");
          const owner = getEncounterParticipantUserId(target);
          const sheet = await transaction.get(
            db
              .collection("users")
              .doc(owner)
              .collection("characters")
              .doc(target.characterId),
          );
          if (!sheet.exists) throw new Error("Ficha vinculada indisponível.");
          const character = mapFirestoreToCharacter(
            sheet.id,
            sheet.data() ?? {},
          );
          if (character.id !== target.characterId || character.userId !== owner)
            throw new Error("Ficha vinculada inválida.");
          captureArchive = await prepareEncounterArchiveCapture(
            db,
            transaction,
            current,
            user.uid,
            "damage",
          );
          const outcome = finishInterposeWindow(
            current.state,
            current.session,
            command,
            character,
            rollForAttempt(),
          );
          resolved = { state: outcome.encounter, session: outcome.session };
        }
      } catch (cause) {
        throw new InterposeHttpError(
          400,
          cause instanceof Error ? cause.message : "Interposição inválida.",
        );
      }
      const settled = await settleHostedImmortality(db, transaction, current, resolved.state, resolved.session);
      const patch = {
        state: settled.encounter, session: settled.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      const updated = { ...current, ...patch };
      const encounter = serializeEncounter(updated);
      captureArchive?.(updated);
      transaction.update(ref, patch);
      return encounter;
    });
    return NextResponse.json({ encounter: result });
  } catch (cause) {
    if (cause instanceof InterposePendingError) {
      return NextResponse.json({ message: cause.message }, { status: 409 });
    }
    if (cause instanceof InterposeHttpError)
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    console.error("[Interpose]", cause);
    return NextResponse.json(
      { message: "A Interposição está indisponível." },
      { status: 500 },
    );
  }
}
