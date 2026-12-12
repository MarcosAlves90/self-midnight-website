import { scheduleOwnDice, type OwnDice } from "../../actor-attack-dice";
import { validD20Faces } from "../../tabletop-dice-receipts";
import { prepareCombatAudit } from "../../combat-audit";
import { allowsTableAccess, assertTableAccess } from "../../private-table-access";
import { isTabletopAccountDocumentId } from "@/lib/tabletop-account-access";
import { readGmTabletopParticipantSheet, readOptionalGmTabletopSheet, TABLETOP_GM_SHEET_UNAVAILABLE } from "@/lib/tabletop-gm-active-sheet";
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
      await assertTableAccess(db, transaction, snapshot.data(), { uid: user.uid, isAdministrator: user.admin === true }, () => new InterposeHttpError(404, "Encontro não encontrado."));
      const current = mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
      await assertAccountsNotUnderErasure(db, current.participantUserIds, transaction);
      if (current.status !== "active" || !current.session || current.state.standaloneAdventure?.paused)
        throw new InterposeHttpError(409, "Encontro indisponível.");
      const gm = user.admin === true && (current.tabletop === true || current.adminId === user.uid);
      if (current.version !== command.version)
        throw new InterposeHttpError(
          409,
          "O encontro mudou. Recarregue para responder.",
        );
      let actingForAnotherSheet = false;
      if (gm && current.tabletop && command.command === "claim" &&
          current.state.interposeWindow?.id === command.windowId &&
          current.state.interposeWindow.eligibleIds.includes(command.interposerId)) {
        const interposer = current.state.participants[command.interposerId];
        if (interposer && getEncounterParticipantUserId(interposer) !== user.uid) {
          const eligible = await readGmTabletopParticipantSheet(db, transaction, current, user.uid, command.interposerId);
          if (!eligible) throw new InterposeHttpError(403, TABLETOP_GM_SHEET_UNAVAILABLE);
          actingForAnotherSheet = true;
        }
      }
      try {
        if (!actingForAnotherSheet) authorizeInterposeCommand(current.state, command, user.uid, gm);
      } catch (cause) {
        throw new InterposeHttpError(403, cause instanceof Error ? cause.message : "Ação não autorizada.");
      }
      const authority = ref.collection("actionAuthority").doc("interpose");
      const pending = current.state.interposeWindow;
      const closing = command.command !== "configure" && pending?.id === command.windowId && pending.round === current.state.round;
      const delegated = closing && current.tabletop ? (await transaction.get(authority)).data() : undefined;
      const audit = await prepareCombatAudit(transaction, ref, current, snapshot.data() ?? {},
        { uid: user.uid, isAdministrator: gm }, "interpose-" + command.command, request,
        { ...command, targetId: pending?.hit.targetId, actorId: pending?.hit.actorId },
        (status, message) => new InterposeHttpError(status, message));
      const closeRevokedWindow = () => {
        // The roll was already made. Close without resolving damage or refunding the spent action.
        const state = { ...current.state };
        delete state.interposeWindow;
        const patch = { state, version: current.version + 1, updatedAt: new Date() };
        audit.record(patch);
        transaction.update(ref, patch);
        transaction.delete(authority);
        return { encounter: serializeEncounter({ ...current, ...patch }) };
      };
      const activeDelegation = pending && delegated?.windowId === pending.id ? delegated : undefined;
      const originalGm: unknown = activeDelegation?.gmId;
      const readResolutionSheet = (gmId: string, participantId: string) => {
        const member = Object.hasOwn(current.state.participants, participantId)
          ? current.state.participants[participantId] : undefined;
        return member?.characterId
          ? readOptionalGmTabletopSheet(db, transaction, gmId, getEncounterParticipantUserId(member), member.characterId)
          : Promise.resolve(null);
      };
      let originalTargetSheet: Awaited<ReturnType<typeof readResolutionSheet>> = null;
      if (pending && activeDelegation) {
        const originGm = originalGm;
        const frozenAttackActorId = activeDelegation.attackActorId ?? activeDelegation.participantId;
        const source = isTabletopAccountDocumentId(originGm) && pending.hit.actorId === frozenAttackActorId &&
          isTabletopAccountDocumentId(activeDelegation.participantId) &&
          await allowsTableAccess(db, transaction, snapshot.data(), { uid: originGm, isAdministrator: true })
          ? await readGmTabletopParticipantSheet(db, transaction, current, originGm, activeDelegation.participantId) : null;
        const needsFrozenAttacker = frozenAttackActorId !== activeDelegation.participantId;
        const frozenAttacker = needsFrozenAttacker && source && isTabletopAccountDocumentId(originGm)
          ? await readGmTabletopParticipantSheet(db, transaction, current, originGm, pending.hit.actorId) : null;
        if (!source || source.ownerId !== activeDelegation.ownerId || source.sheet.id !== activeDelegation.characterId ||
            (needsFrozenAttacker && (!frozenAttacker || frozenAttacker.ownerId !== activeDelegation.attackActorOwnerId ||
              frozenAttacker.sheet.id !== activeDelegation.attackActorSheetId))) {
          return closeRevokedWindow();
        }
        if (!isTabletopAccountDocumentId(originGm)) return closeRevokedWindow();
        originalTargetSheet = await readResolutionSheet(originGm, pending.hit.targetId);
        if (!originalTargetSheet) return closeRevokedWindow();
      }
      if (command.command === "configure") {
        assertEncounterMutationAllowed(current.state);
      }
      current.session = await settleHostedEnhancedTraitSession(db, transaction, current, current.session);
      let resolved;
      let presentation: OwnDice | undefined;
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
          const sheet = isTabletopAccountDocumentId(originalGm)
            ? (command.command === "finish" ? originalTargetSheet : await readResolutionSheet(originalGm, targetId))
            : await transaction.get(
            db
              .collection("users")
              .doc(owner)
              .collection("characters")
              .doc(target.characterId),
          );
          if (!sheet && activeDelegation) return closeRevokedWindow();
          if (!sheet?.exists) throw new Error("Ficha vinculada indisponível.");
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
          const faces: number[] = [];
          const canonical = audit.roll(rollForAttempt());
          const outcome = finishInterposeWindow(
            current.state,
            current.session,
            command,
            character,
            () => {
              const face = canonical();
              if (faces.length < 129) faces.push(face);
              return face;
            },
          );
          // Finishing an attack is not permission to see the recipient's
          // private resistance. Only that sheet's owner or its adjudicating GM.
          if (current.tabletop && (owner === user.uid || gm) && validD20Faces(faces))
            presentation = { faces, subjectIds: [outcome.targetId] };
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
      audit.record(patch);
      transaction.update(ref, patch);
      if (delegated) transaction.delete(authority);
      return { encounter, presentation, version: { version: patch.version, updatedAt: patch.updatedAt }, gm };
    });
    if ("version" in result && result.version && result.presentation)
      scheduleOwnDice(ref, { uid: user.uid, isAdministrator: result.gm === true }, result.version, result.presentation);
    return NextResponse.json({ encounter: result.encounter });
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
