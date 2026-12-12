import { projectOwnSingleCheckDice, scheduleOwnDice } from "../../actor-attack-dice";
import { prepareCombatAudit } from "../../combat-audit";
import { assertTableAccess } from "../../private-table-access";
import { preserveDeferredHostedTraits, settleHostedEnhancedTraitSession, type ScopedGmTraits } from "../../hosted-enhanced-traits";
import { authorizeGmActiveTurnSheet, readOptionalGmTabletopSheet, TABLETOP_GM_SHEET_UNAVAILABLE } from "@/lib/tabletop-gm-active-sheet";
import { isEncounterReferee } from "../encounter-route-support";
import { assertAccountNotUnderErasure, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import {
  assertEncounterMutationAllowed,
  InterposePendingError,
} from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { NextResponse } from "next/server";
import { captureEncounterArchiveOutcome } from "@/lib/encounter-archive/storage";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import {
  executeDemoralize,
  parseDemoralizeInput,
} from "@/modules/encounter-session-state";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { assertTabletopDemoralizeAuthorized } from "@/modules/encounter-state/application/encounter-event-policy";
import {
  assertAdministrator,
  EncounterRouteHttpError,
  mapStoredEncounter,
  serializeEncounter,
  verifyRequest,
} from "../encounter-route-support";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ encounterId: string }> },
) {
  const user = await verifyRequest(request);
  if (!user)
    return NextResponse.json(
      { message: "Usuário não autenticado" },
      { status: 401 },
    );

  let input;
  try {
    input = parseDemoralizeInput(await request.json());
  } catch (error) {
    return NextResponse.json(
      {
        message: error instanceof Error ? error.message : "Entrada inválida.",
      },
      { status: 400 },
    );
  }

  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const reference = db.collection("encounters").doc(encounterId);
    // A Firestore retry reuses dice already drawn for this request. Authorize
    // and validate the action first; a blocked check never draws dice.
    const rolls: number[] = [];
    const updated = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, user.uid, transaction);
      const snapshot = await transaction.get(reference);
      if (!snapshot.exists)
        throw new EncounterRouteHttpError(404, "Encontro não encontrado.");
      await assertTableAccess(db, transaction, snapshot.data(), user, () => new EncounterRouteHttpError(404, "Encontro não encontrado."));
      const current = mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
      await assertAccountsNotUnderErasure(db, current.participantUserIds, transaction);
      const isReferee = isEncounterReferee(current, user.uid, user.isAdministrator);
      if (!current.tabletop || isReferee) {
        assertAdministrator(current, user.uid, "adjudicar desmoralização", user.isAdministrator);
      } else if (!current.participantUserIds.includes(user.uid)) {
        throw new EncounterRouteHttpError(403, "Usuário não é participante da mesa.");
      }
      if (current.status !== "active" || !current.session) {
        throw new EncounterRouteHttpError(409, "A mesa não está ativa ou não possui estado de combate.");
      }
      assertEncounterMutationAllowed(current.state);
      if (
        input.expectedVersion !== current.version ||
        input.actorId !== current.state.activeParticipantId
      ) {
        throw new EncounterRouteHttpError(
          409,
          "O encontro ou o turno mudou; recarregue e tente novamente.",
        );
      }
      const audit = await prepareCombatAudit(transaction, reference, current, snapshot.data() ?? {},
        user, "demoralize", request, input, (status, message) => new EncounterRouteHttpError(status, message));
      const active = current.state.participants[input.actorId];
      const delegated = current.tabletop && isReferee && active?.characterId && !active.npcCampaignId &&
        getEncounterParticipantUserId(active) !== user.uid
        ? await authorizeGmActiveTurnSheet(db, transaction, current, user, input.expectedVersion,
          (status, message) => new EncounterRouteHttpError(status, message))
        : null;
      if (delegated && (input.interaction !== "understands" || input.leverage !== 0))
        throw new EncounterRouteHttpError(403, "Somente a adjudicação direta pode alterar as circunstâncias.");
      try {
        if (!delegated) assertTabletopDemoralizeAuthorized({
          tabletop: current.tabletop,
          actorId: user.uid,
          isAdministrator: isReferee,
          adminId: current.adminId,
          participantUserIds: current.participantUserIds,
          state: current.state,
        }, input);
      } catch (cause) {
        throw new EncounterRouteHttpError(403, cause instanceof Error ? cause.message : "Evento não autorizado.");
      }
      if (input.actorId === input.targetId)
        throw new EncounterRouteHttpError(
          400,
          "O alvo deve ser diferente do autor.",
        );

      const scopedTraits: ScopedGmTraits | undefined = delegated ? { gmId: user.uid, deferred: new Map() } : undefined;
      current.session = await settleHostedEnhancedTraitSession(db, transaction, current, current.session, scopedTraits);
      const load = async (id: string) => {
        const participant = Object.prototype.hasOwnProperty.call(
          current.state.participants,
          id,
        )
          ? current.state.participants[id]
          : undefined;
        const ownerId = participant
          ? getEncounterParticipantUserId(participant)
          : undefined;
        if (
          !participant?.characterId ||
          participant.kind === "object" ||
          !ownerId
        ) {
          if (delegated) throw new EncounterRouteHttpError(403, TABLETOP_GM_SHEET_UNAVAILABLE);
          throw new EncounterRouteHttpError(409, "O participante não possui uma ficha vinculada.");
        }
        const sheet = delegated
          ? id === delegated.participantId ? delegated.sheet
            : await readOptionalGmTabletopSheet(db, transaction, user.uid, ownerId, participant.characterId)
          : await transaction.get(db.collection("users").doc(ownerId).collection("characters").doc(participant.characterId));
        if (!sheet?.exists) {
          if (delegated) throw new EncounterRouteHttpError(403, TABLETOP_GM_SHEET_UNAVAILABLE);
          throw new EncounterRouteHttpError(409, "A ficha vinculada não foi encontrada.");
        }
        return mapFirestoreToCharacter(sheet.id, sheet.data()!);
      };
      const [actor, target] = await Promise.all([
        load(input.actorId),
        load(input.targetId),
      ]);

      let resolution;
      const actorFaces: number[] = [];
      try {
        let rollIndex = 0;
        resolution = executeDemoralize(
          current.state,
          current.session,
          input,
          actor,
          target,
          user.uid,
          audit.roll(() => {
            const index = rollIndex++;
            return (rolls[index] ??= Math.floor(Math.random() * 20) + 1);
          }),
          (face) => { if (current.tabletop && actorFaces.length < 2) actorFaces.push(face); },
        );
      } catch (error) {
        throw new EncounterRouteHttpError(
          409,
          error instanceof Error ? error.message : "Ação indisponível.",
        );
      }
      const changed = {
        state: resolution.encounter,
        session: {
          ...resolution.session,
          demoralizeHistory: [
            ...(current.session.demoralizeHistory ?? []),
            resolution.occurrence,
          ],
        },
        version: current.version + 1,
        updatedAt: new Date(),
      };
      const next = { ...current, ...changed };
      const persisted = { ...changed, session: preserveDeferredHostedTraits(changed.state, changed.session, scopedTraits) };
      await captureEncounterArchiveOutcome(
        db,
        transaction,
        current,
        { ...current, ...persisted },
        user.uid,
        "demoralize",
      );
      audit.record(persisted);
      transaction.update(reference, persisted);
      return { encounter: next, presentation: projectOwnSingleCheckDice(actorFaces, input.actorId) };
    });
    scheduleOwnDice(reference, user, updated.encounter, updated.presentation);
    return NextResponse.json({ encounter: serializeEncounter(updated.encounter) });
  } catch (error) {
    if (error instanceof InterposePendingError) {
      return NextResponse.json({ message: error.message }, { status: 409 });
    }
    if (error instanceof EncounterRouteHttpError) {
      return NextResponse.json(
        { message: error.message },
        { status: error.status },
      );
    }
    console.error("[EncounterAPI] Demoralize failed", error);
    return NextResponse.json(
      { message: "Não foi possível desmoralizar." },
      { status: 500 },
    );
  }
}
