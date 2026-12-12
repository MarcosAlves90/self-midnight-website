import { scheduleOwnDice } from "../../actor-attack-dice";
import { validD20Faces } from "../../tabletop-dice-receipts";
import { prepareCombatAudit } from "../../combat-audit";
import { assertTableAccess } from "../../private-table-access";
import { isEncounterReferee } from "../encounter-route-support";
import { assertAccountNotUnderErasure, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import {
  assertEncounterMutationAllowed,
  InterposePendingError,
} from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import {
  adjudicatedHeroPointLabels,
  decideHeroPointUse,
  requestHeroPointUse,
} from "@/modules/hero-point-uses/domain/adjudicated-hero-point";
import type { AdjudicatedHeroPointUse } from "@/modules/session-state/domain/types";
import {
  EncounterRouteHttpError,
  mapStoredEncounter,
  verifyRequest,
} from "../encounter-route-support";

export const runtime = "nodejs";

function text(value: unknown, name: string, max = 600): string {
  if (
    typeof value !== "string" ||
    value.trim().length === 0 ||
    value.trim().length > max
  )
    throw new EncounterRouteHttpError(400, `${name} inválido.`);
  return value.trim();
}

function parseInput(raw: unknown) {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    throw new EncounterRouteHttpError(400, "Pedido inválido.");
  const body = raw as Record<string, unknown>;
  const id = text(body.id, "Identificador", 128);
  if (!/^[\w-]+$/.test(id))
    throw new EncounterRouteHttpError(400, "Identificador inválido.");

  if (body.action === "request") {
    const use = body.use;
    if (
      typeof use !== "string" ||
      !Object.hasOwn(adjudicatedHeroPointLabels, use)
    )
      throw new EncounterRouteHttpError(400, "Uso de Hero Point inválido.");
    return {
      action: "request" as const,
      id,
      use: use as AdjudicatedHeroPointUse,
      participantId: text(body.participantId, "Personagem", 300),
      description: text(body.description, "Descrição"),
      ...(use === "heroic-feat"
        ? { advantageId: text(body.advantageId, "Vantagem", 128) }
        : {}),
    };
  }
  if (body.action === "decide" && typeof body.approved === "boolean") {
    return {
      action: "decide" as const,
      id,
      approved: body.approved,
      outcome: text(body.outcome, "Decisão"),
      confirmed: body.confirmed === true,
      ...(typeof body.counterRank === "number"
        ? { counterRank: body.counterRank }
        : {}),
      ...(typeof body.incomingRank === "number"
        ? { incomingRank: body.incomingRank }
        : {}),
    };
  }
  throw new EncounterRouteHttpError(400, "Operação inválida.");
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ encounterId: string }> },
) {
  const user = await verifyRequest(request);
  if (!user)
    return NextResponse.json(
      { message: "Autenticação necessária." },
      { status: 401 },
    );

  try {
    const input = parseInput(await request.json().catch(() => null));
    const { encounterId } = await params;
    const db = getAdminDb();
    const reference = db.collection("encounters").doc(encounterId);
    const now = new Date();
    // Every transaction retry must resolve the same reaction rolls.
    const rolls =
      input.action === "decide" && input.approved
        ? [randomInt(1, 21), randomInt(1, 21), randomInt(1, 21)]
        : [];
    const rollToPresent = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, user.uid, transaction);
      const snapshot = await transaction.get(reference);
      if (!snapshot.exists)
        throw new EncounterRouteHttpError(404, "Encontro não encontrado.");
      await assertTableAccess(db, transaction, snapshot.data(), user, () => new EncounterRouteHttpError(404, "Encontro não encontrado."));
      const current = mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
      await assertAccountsNotUnderErasure(db, current.participantUserIds, transaction);
      const isMaster = isEncounterReferee(current, user.uid, user.isAdministrator);
      if (!isMaster && !current.participantUserIds.includes(user.uid))
        throw new EncounterRouteHttpError(
          403,
          "Acesso restrito a este encontro.",
        );
      if (input.action === "decide" && !isMaster)
        throw new EncounterRouteHttpError(
          403,
          "Somente o mestre pode julgar o pedido.",
        );
      assertEncounterMutationAllowed(current.state);
      const session = current.session;
      if (current.status !== "active" || !session)
        throw new EncounterRouteHttpError(409, "Encontro sem sessão ativa.");
      const stored = session.heroPointAdjudications?.find(
        ({ id }) => id === input.id,
      );
      const participantId =
        input.action === "request"
          ? input.participantId
          : stored?.participantId;
      if (!participantId)
        throw new EncounterRouteHttpError(404, "Pedido não encontrado.");
      const audit = await prepareCombatAudit(transaction, reference, current, snapshot.data() ?? {}, user,
        "hero-point-" + input.action, request, { ...input, participantId },
        (status, message) => new EncounterRouteHttpError(status, message));
      const participant = current.state.participants[participantId];
      const ownerId = participant && getEncounterParticipantUserId(participant);
      if (
        input.action === "request" &&
        (!participant ||
          !Object.hasOwn(current.state.participants, participantId) ||
          participant.kind === "object" ||
          ownerId !== user.uid)
      )
        throw new EncounterRouteHttpError(
          403,
          "Use apenas Hero Points do seu próprio personagem.",
        );
      if (
        input.action === "decide" &&
        input.approved &&
        (!participant ||
          !ownerId ||
          participant.kind === "object" ||
          ownerId !== stored?.requestedBy)
      )
        throw new EncounterRouteHttpError(
          409,
          "O personagem já não corresponde ao pedido.",
        );
      const turnKey = `${current.state.round}:${current.state.activeParticipantId ?? ""}`;
      if (
        input.action === "request" &&
        input.use === "instant-counter" &&
        (!current.state.started || !current.state.activeParticipantId)
      )
        throw new EncounterRouteHttpError(
          409,
          "A contraposição exige um efeito recebido durante o encontro.",
        );
      let ownedAdvantageIds: string[] = [];
      if (
        input.action === "decide" &&
        input.approved &&
        stored?.use === "heroic-feat" &&
        !stored.decision
      ) {
        if (!participant?.characterId || !ownerId)
          throw new EncounterRouteHttpError(
            409,
            "A façanha exige uma ficha vinculada.",
          );
        const characterSnapshot = await transaction.get(
          db
            .collection("users")
            .doc(ownerId)
            .collection("characters")
            .doc(participant.characterId),
        );
        if (!characterSnapshot.exists)
          throw new EncounterRouteHttpError(
            409,
            "A ficha vinculada não está disponível.",
          );
        const character = mapFirestoreToCharacter(
          characterSnapshot.id,
          characterSnapshot.data() ?? {},
        );
        if (
          character.id !== participant.characterId ||
          character.userId !== ownerId
        )
          throw new EncounterRouteHttpError(
            409,
            "A ficha vinculada não corresponde ao personagem.",
          );
        ownedAdvantageIds = character.advantages.map(
          ({ advantageId }) => advantageId,
        );
      }

      let next;
      let rollIndex = 0;
      try {
        next =
          input.action === "request"
            ? requestHeroPointUse(session, {
                id: input.id,
                participantId,
                requestedBy: user.uid,
                requestedAt: now.toISOString(),
                use: input.use,
                description: input.description,
                turnKey,
                ...(input.advantageId === undefined
                  ? {}
                  : { advantageId: input.advantageId }),
              })
            : decideHeroPointUse(
                session,
                {
                  ...input,
                  actor: user.uid,
                  now: now.toISOString(),
                  turnKey,
                  ownTurnActive:
                    current.state.activeParticipantId === participantId,
                  ownedAdvantageIds,
                },
                audit.roll(() => rolls[rollIndex++]!),
              );
      } catch (error) {
        throw new EncounterRouteHttpError(
          409,
          error instanceof Error ? error.message : "Gasto inválido.",
        );
      }
      if (next !== session) {
        const patch = {
          session: next,
          version: current.version + 1,
          updatedAt: now,
        };
        audit.record(patch);
        transaction.update(reference, patch);
        const counter = input.action === "decide" && !stored?.decision
          ? next.heroPointAdjudications?.find(({ id }) => id === input.id)?.decision?.counter : undefined;
        if (current.tabletop && counter) {
          const faces = [counter.counterD20, counter.incomingD20,
            ...(counter.tieBreakD20 === undefined ? [] : [counter.tieBreakD20])];
          if (rollIndex === faces.length && validD20Faces(faces)) {
            return { patch, dice: { faces, subjectIds: [participantId] } };
          }
        }
      }
    });
    if (rollToPresent) scheduleOwnDice(reference, user, rollToPresent.patch, rollToPresent.dice);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof InterposePendingError) {
      return NextResponse.json({ message: error.message }, { status: 409 });
    }
    if (error instanceof EncounterRouteHttpError)
      return NextResponse.json(
        { message: error.message },
        { status: error.status },
      );
    return NextResponse.json(
      { message: "Não foi possível registrar o uso de Hero Point." },
      { status: 500 },
    );
  }
}
