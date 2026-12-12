import { prepareCombatAudit } from "../../combat-audit";
import { assertTableAccess } from "../../private-table-access";
import { isEncounterReferee } from "../encounter-route-support";
import { createHash, randomInt, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import {
  AccountErasureWriteLocked,
  assertAccountsNotUnderErasure,
} from "@/lib/account-erasure-write-guard";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import type {
  AssessmentInput,
  AssessmentReport,
} from "@/modules/advantages/domain/assessment-report";
import {
  CHARACTER_DEFENSE_IDS,
  projectCharacterToughness,
} from "@/modules/character-defense";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import {
  assertEncounterMutationAllowed,
  InterposePendingError,
} from "@/modules/encounter-state/domain/interpose-mutation-policy";
import {
  isAssessmentParticipantId,
  parseAssessmentCommand,
} from "@/modules/encounter-session-state/application/assessment-command";
import type {
  AssessmentView,
  PublishedAssessmentView,
} from "@/modules/encounter-session-state/application/assessment-response";
import {
  discloseAssessment,
  executeAssessment,
} from "@/modules/encounter-session-state/application/execute-assessment";
import {
  assertAdministrator,
  EncounterRouteHttpError,
  mapStoredEncounter,
  verifyRequest,
} from "../encounter-route-support";

export const runtime = "nodejs";
type Context = { params: Promise<{ encounterId: string }> };
type StoredAssessment = {
  assessmentId: string;
  ownerId: string;
  gmId: string;
  actorSheetId: string;
  targetOwnerId: string;
  targetSheetId: string;
  targetId: string;
} & (
  | {
      status: "pending";
      draft: ReturnType<typeof executeAssessment>["privateDraft"];
      comparisons: AssessmentInput["comparisons"];
    }
  | { status: "published"; report: AssessmentReport }
);
const DEFENSE_LABELS = {
  aparar: "Aparar",
  esquiva: "Esquiva",
  fortitude: "Fortitude",
  resistencia: "Resistência",
  vontade: "Vontade",
} as const;

function reply(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
function failure(error: unknown) {
  if (error instanceof EncounterRouteHttpError)
    return reply({ message: error.message }, error.status);
  if (
    error instanceof InterposePendingError ||
    error instanceof AccountErasureWriteLocked
  )
    return reply({ message: error.message }, 409);
  return reply({ message: "Não foi possível processar a Avaliação." }, 500);
}
function notFound(): never {
  throw new EncounterRouteHttpError(404, "Avaliação não encontrada.");
}
function readEncounter(snapshot: FirebaseFirestore.DocumentSnapshot) {
  if (!snapshot.exists) return notFound();
  return mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
}
function liveParticipant(
  current: ReturnType<typeof readEncounter>,
  id: string,
) {
  const participant = Object.hasOwn(current.state.participants, id)
    ? current.state.participants[id]
    : undefined;
  const ownerId = participant && getEncounterParticipantUserId(participant);
  if (!participant?.characterId || participant.kind === "object" || !ownerId)
    return notFound();
  return { ownerId, sheetId: participant.characterId };
}
function resultRef(
  db: ReturnType<typeof getAdminDb>,
  encounterId: string,
  actorId: string,
) {
  // One bounded item per encounter/actor. Private drafts never go in an archive.
  const key = createHash("sha256")
    .update(JSON.stringify([encounterId, actorId]))
    .digest("hex");
  return db.collection("encounterAssessments").doc(key);
}
function gmView(row: StoredAssessment): AssessmentView {
  return row.status === "pending"
    ? {
        status: row.status,
        assessmentId: row.assessmentId,
        targetId: row.targetId,
        outcome: row.draft.outcome,
        degree: row.draft.degree,
        comparisons: row.comparisons,
      }
    : {
        status: row.status,
        assessmentId: row.assessmentId,
        targetId: row.targetId,
        report: row.report,
      };
}
function ownerView(
  row: Extract<StoredAssessment, { status: "published" }>,
): PublishedAssessmentView {
  return {
    status: row.status,
    assessmentId: row.assessmentId,
    targetId: row.targetId,
    report: row.report,
  };
}

export async function GET(request: Request, { params }: Context) {
  const user = await verifyRequest(request);
  if (!user) return reply({ message: "Autenticação necessária." }, 401);
  const actorId = new URL(request.url).searchParams.get("actorId");
  if (!isAssessmentParticipantId(actorId))
    return reply({ message: "Informe quem fez a Avaliação." }, 400);
  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const assessment = await db.runTransaction(async (tx) => {
      const snapshot = await tx.get(db.collection("encounters").doc(encounterId));
      await assertTableAccess(db, tx, snapshot.data(), user, () => new EncounterRouteHttpError(404, "Encontro não encontrado."));
      const current = readEncounter(snapshot);
      const actor = liveParticipant(current, actorId);
      const isGm = isEncounterReferee(current, user.uid, user.isAdministrator);
      if (!isGm && actor.ownerId !== user.uid) return notFound();
      const row = (await tx.get(resultRef(db, encounterId, actorId))).data() as
        | StoredAssessment
        | undefined;
      if (
        !row ||
        row.gmId !== current.adminId ||
        row.ownerId !== actor.ownerId ||
        row.actorSheetId !== actor.sheetId
      )
        return null;
      if (isGm) return gmView(row);
      return row.status === "published" ? ownerView(row) : null;
    });
    return reply({ assessment });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  const user = await verifyRequest(request);
  if (!user) return reply({ message: "Autenticação necessária." }, 401);
  let command;
  try {
    command = parseAssessmentCommand(await request.json());
  } catch {
    return reply({ message: "Dados de Avaliação inválidos." }, 400);
  }
  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const encounterRef = db.collection("encounters").doc(encounterId);
    const ref = resultRef(db, encounterId, command.actorId);
    const assessmentId = randomUUID();
    const dice: number[] = [];
    const assessment = await db.runTransaction(async (tx) => {
      const snapshot = await tx.get(encounterRef);
      await assertTableAccess(db, tx, snapshot.data(), user, () => new EncounterRouteHttpError(404, "Encontro não encontrado."));
      const current = readEncounter(snapshot);
      if (!isEncounterReferee(current, user.uid, user.isAdministrator)) {
        throw new EncounterRouteHttpError(
          403,
          "Somente o mestre pode adjudicar Avaliação.",
        );
      }
      const row = (await tx.get(ref)).data() as StoredAssessment | undefined;
      const audit = await prepareCombatAudit(tx, encounterRef, current, snapshot.data() ?? {}, user,
        "assessment-" + command.action, request, { ...command, ...(row ? { previousTargetId: row.targetId } : {}) },
        (status, message) => new EncounterRouteHttpError(status, message), { privateRecord: true });
      if (command.action === "discard") {
        if (!row || row.assessmentId !== command.assessmentId)
          return notFound();
        // Deleting the private item is safe even after the scene or actor has gone.
        await assertAccountsNotUnderErasure(db, [user.uid], tx);
        tx.delete(ref);
        audit.record({}, true);
        return null;
      }
      assertAdministrator(current, user.uid, "adjudicar Avaliação", user.isAdministrator);
      const actor = liveParticipant(current, command.actorId);
      if (command.action !== "roll") {
        if (
          !row ||
          row.assessmentId !== command.assessmentId ||
          row.gmId !== user.uid ||
          row.ownerId !== actor.ownerId ||
          row.actorSheetId !== actor.sheetId
        )
          return notFound();
        if (row.status === "published") return gmView(row);
        const target = liveParticipant(current, row.targetId);
        if (
          target.ownerId !== row.targetOwnerId ||
          target.sheetId !== row.targetSheetId
        )
          return notFound();
        await assertAccountsNotUnderErasure(
          db,
          [user.uid, actor.ownerId, target.ownerId],
          tx,
        );
        const { draft, comparisons, ...base } = row;
        try {
          const report = discloseAssessment(draft, actor.ownerId, {
            comparisons,
            exactBonusIds: command.exactBonusIds,
            misdirection: command.misdirection,
          });
          const next = { ...base, status: "published" as const, report };
          tx.set(ref, next);
          audit.record({}, true);
          return gmView(next);
        } catch (err) {
          throw new EncounterRouteHttpError(
            400,
            err instanceof Error ? err.message : "Revelação inválida.",
          );
        }
      }
      assertEncounterMutationAllowed(current.state);
      if (current.version !== command.expectedVersion)
        throw new EncounterRouteHttpError(
          409,
          "O encontro mudou; recarregue e tente novamente.",
        );
      if (
        row?.status === "pending" &&
        row.gmId === user.uid &&
        row.ownerId === actor.ownerId &&
        row.actorSheetId === actor.sheetId
      )
        throw new EncounterRouteHttpError(
          409,
          "Compartilhe a Avaliação pendente antes de fazer outra.",
        );
      const target = liveParticipant(current, command.targetId);
      await assertAccountsNotUnderErasure(
        db,
        [user.uid, actor.ownerId, target.ownerId],
        tx,
      );
      const sheet = async ({ ownerId, sheetId }: typeof actor) => {
        const snap = await tx.get(
          db
            .collection("users")
            .doc(ownerId)
            .collection("characters")
            .doc(sheetId),
        );
        if (!snap.exists) return notFound();
        return mapFirestoreToCharacter(snap.id, snap.data() ?? {});
      };
      const [actorSheet, targetSheet] = await Promise.all([
        sheet(actor),
        sheet(target),
      ]);
      try {
        const projection = (sheet: typeof actorSheet, participantId: string) =>
          projectCharacterToughness({
            attributes: sheet.attributes,
            defenses: sheet.defenses,
            powers: sheet.powers,
            advantages: sheet.advantages,
            powerLevel: sheet.status.powerLevel,
            session: current.session,
            participantId,
          });
        const own = projection(actorSheet, command.actorId);
        const opposing = projection(targetSheet, command.targetId);
        const comparisons = [
          ...command.attacks,
          ...CHARACTER_DEFENSE_IDS.map((id) => ({
            id: `defense-${id}`,
            label: DEFENSE_LABELS[id],
            own: id === "resistencia" ? own.total : own.defenses[id].total,
            opponent:
              id === "resistencia"
                ? opposing.total
                : opposing.defenses[id].total,
          })),
        ];
        let index = 0;
        const result = executeAssessment(
          {
            encounter: current.state,
            session: current.session,
            actorId: command.actorId,
            targetId: command.targetId,
            actorSheet,
            targetSheet,
            gmId: current.adminId,
            callerId: user.uid,
            accuratelyPerceived: command.accuratelyPerceived,
          },
          audit.roll(() => {
            const slot = index++;
            return (dice[slot] ??= randomInt(1, 21));
          }),
        );
        const next: StoredAssessment = {
          assessmentId,
          ownerId: actor.ownerId,
          actorSheetId: actor.sheetId,
          gmId: user.uid,
          targetId: command.targetId,
          targetOwnerId: target.ownerId,
          targetSheetId: target.sheetId,
          status: "pending",
          draft: result.privateDraft,
          comparisons,
        };
        tx.set(ref, next);
        const patch = result.encounter !== current.state
          ? { state: result.encounter, version: current.version + 1, updatedAt: new Date() } : undefined;
        if (patch) tx.update(encounterRef, patch);
        audit.record(patch ?? {}, true);
        return gmView(next);
      } catch (err) {
        throw new EncounterRouteHttpError(
          409,
          err instanceof Error ? err.message : "Avaliação indisponível.",
        );
      }
    });
    return reply({ assessment });
  } catch (error) {
    return failure(error);
  }
}
