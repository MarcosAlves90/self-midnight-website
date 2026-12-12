import { prepareCombatAudit } from "../../combat-audit";
import { assertTableAccess } from "../../private-table-access";
import { assertAccountNotUnderErasure, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import {
  assertEncounterMutationAllowed,
  InterposePendingError,
} from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { prepareEncounterArchiveCapture } from "@/lib/encounter-archive/storage";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { grantEncounterHeroPoint } from "@/modules/encounter-session-state";
import { parseEncounterHeroPointGrantInput } from "@/app/api/encounters/encounter-api";
import {
  assertAdministrator,
  EncounterRouteHttpError,
  mapStoredEncounter,
  serializeEncounter,
  verifyRequest,
} from "../encounter-route-support";
import type {
  EncounterDocument,
  EncounterHeroPointGrantExecution,
  ExecuteEncounterHeroPointGrantInput,
} from "@/services/repository/encounter-repo";

export const runtime = "nodejs";

async function executeNarrativeHeroPointGrant(
  encounterId: string,
  userId: string,
  isSiteAdministrator: boolean,
  input: ExecuteEncounterHeroPointGrantInput,
  request: Request,
): Promise<EncounterHeroPointGrantExecution> {
  const db = getAdminDb();
  const encounterReference = db.collection("encounters").doc(encounterId);
  return db.runTransaction(async (transaction) => {
    await assertAccountNotUnderErasure(db, userId, transaction);
    const snapshot = await transaction.get(encounterReference);
    if (!snapshot.exists) {
      throw new EncounterRouteHttpError(404, "Encontro não encontrado");
    }
    await assertTableAccess(db, transaction, snapshot.data(), { uid: userId, isAdministrator: isSiteAdministrator }, () => new EncounterRouteHttpError(404, "Encontro não encontrado"));
    const current = mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
    await assertAccountsNotUnderErasure(db, current.participantUserIds, transaction);
    const captureArchive = await prepareEncounterArchiveCapture(
      db,
      transaction,
      current,
      userId,
      "hero-point-grants",
    );
    assertAdministrator(current, userId, "conceder Hero Points", isSiteAdministrator);
    assertEncounterMutationAllowed(current.state);

    const existingComplication = current.session.complicationOccurrences?.find(
      (occurrence) => occurrence.id === input.occurrenceId,
    );
    if (existingComplication) {
      throw new EncounterRouteHttpError(
        409,
        "O id da ocorrência já foi usado por uma complicação",
      );
    }
    const existingGrant = Object.values(current.session.participants)
      .flatMap((participant) => participant.heroPointGrants ?? [])
      .find((grant) => grant.id === input.occurrenceId);
    if (existingGrant) {
      if (
        existingGrant.participantId !== input.participantId ||
        existingGrant.source !== input.source ||
        existingGrant.reason !== input.reason
      ) {
        throw new EncounterRouteHttpError(
          409,
          "O id da ocorrência já foi usado por outra concessão de Hero Point",
        );
      }
      return { encounter: current, grant: existingGrant, duplicate: true };
    }

    const participant = current.state.participants[input.participantId];
    const sessionParticipant =
      current.session.participants[input.participantId];
    if (
      !participant ||
      participant.kind === "object" ||
      participant.npcCampaignId
    ) {
      throw new EncounterRouteHttpError(
        400,
        "O alvo da concessão deve ser um personagem de jogador",
      );
    }
    if (!sessionParticipant || sessionParticipant.kind === "object") {
      throw new EncounterRouteHttpError(
        409,
        "O alvo da concessão não possui estado de personagem",
      );
    }

    const award = grantEncounterHeroPoint(current.session, {
      occurrenceId: input.occurrenceId,
      participantId: input.participantId,
      reason: input.reason,
      source: input.source,
    });
    if (!award.changed) {
      throw new EncounterRouteHttpError(
        409,
        "A concessão já foi registrada com dados diferentes",
      );
    }
    const updated: EncounterDocument = {
      ...current,
      session: award.session,
      version: current.version + 1,
      updatedAt: new Date(),
    };
    const audit = await prepareCombatAudit(transaction, encounterReference, current, snapshot.data() ?? {},
      { uid: userId, isAdministrator: isSiteAdministrator }, "hero-point-grant", request, input,
      (status, message) => new EncounterRouteHttpError(status, message));
    captureArchive(updated);
    const patch = {
      session: updated.session,
      version: updated.version,
      updatedAt: updated.updatedAt,
    };
    audit.record(patch);
    transaction.update(encounterReference, patch);
    return { encounter: updated, grant: award.occurrence, duplicate: false };
  });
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

  let body: unknown;
  try {
    body = await request.json();
  } catch (cause) {
    return NextResponse.json(
      { message: cause instanceof Error ? cause.message : "Entrada inválida" },
      { status: 400 },
    );
  }

  let input: ExecuteEncounterHeroPointGrantInput;
  try {
    input = parseEncounterHeroPointGrantInput(body);
  } catch (cause) {
    return NextResponse.json(
      { message: cause instanceof Error ? cause.message : "Entrada inválida" },
      { status: 400 },
    );
  }

  try {
    const { encounterId } = await params;
    const execution = await executeNarrativeHeroPointGrant(
      encounterId,
      user.uid, user.isAdministrator,
      input, request,
    );
    return NextResponse.json({
      encounter: serializeEncounter(execution.encounter),
      grant: execution.grant,
      duplicate: execution.duplicate,
    });
  } catch (cause) {
    if (cause instanceof InterposePendingError) {
      return NextResponse.json({ message: cause.message }, { status: 409 });
    }
    if (cause instanceof EncounterRouteHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] Hero Point grant failed", cause);
    return NextResponse.json(
      { message: "Não foi possível conceder o Hero Point" },
      { status: 500 },
    );
  }
}
