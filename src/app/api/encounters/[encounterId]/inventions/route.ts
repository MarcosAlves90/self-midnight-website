import { tabletopDiceAvailable, validD20Faces } from "../../tabletop-dice-receipts";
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
import { hasPositiveAdvantage } from "@/modules/advantages";
import { getPowerLimitEvaluations, inventionEffectNeedsReview } from "@/modules/powers/domain/power-validation";
import type {
  InventionView,
  InventionOptions,
} from "@/modules/encounter-session-state/application/invention-response";
import { projectInventionForOwner } from "@/modules/advantages/domain/invention-project";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { InterposePendingError } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { isAssessmentParticipantId } from "@/modules/encounter-session-state/application/assessment-command";
import {
  applyInventionCommand,
  type InventionLedger,
} from "@/modules/encounter-session-state/application/execute-invention";
import {
  isInventionPowerId,
  parseInventionCommand,
} from "@/modules/encounter-session-state/application/invention-command";
import type { Power } from "@/modules/powers/domain/types";
import {
  EncounterRouteHttpError,
  mapStoredEncounter,
  verifyRequest,
} from "../encounter-route-support";

export const runtime = "nodejs";
type Context = { params: Promise<{ encounterId: string }> };
type Db = ReturnType<typeof getAdminDb>;
type Stored = { ownerId: string; gmId: string; ledger: InventionLedger };
type Encounter = ReturnType<typeof mapStoredEncounter>;

function respond(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
function notFound(): never {
  throw new EncounterRouteHttpError(
    404,
    "Projeto ou participante indisponível.",
  );
}
function failure(error: unknown) {
  if (error instanceof EncounterRouteHttpError)
    return respond({ message: error.message }, error.status);
  if (
    error instanceof InterposePendingError ||
    error instanceof AccountErasureWriteLocked
  )
    return respond({ message: error.message }, 409);
  return respond({ message: "Não foi possível processar o projeto." }, 500);
}
function participant(current: Encounter, actorId: string) {
  const actor = Object.hasOwn(current.state.participants, actorId)
    ? current.state.participants[actorId]
    : undefined;
  const ownerId = actor && getEncounterParticipantUserId(actor);
  if (!ownerId || !actor?.characterId || actor.kind === "object")
    return notFound();
  return { ownerId, sheetId: actor.characterId };
}
function ledgerRef(db: Db, gmId: string, ownerId: string, sheetId: string) {
  const key = createHash("sha256")
    .update(JSON.stringify([gmId, ownerId, sheetId]))
    .digest("hex");
  return db.collection("encounterInventionProjects").doc(key);
}
function view(row: Stored, viewerId: string, sceneId: string): InventionView {
  const project = row.ledger.project;
  return {
    stage: row.ledger.status,
    project: projectInventionForOwner(project, viewerId),
    thisScene: project.usedInScene === sceneId && project.phase === "spent",
    canAcceptRush:
      row.ledger.status === "rush-offer" && row.ledger.sceneId === sceneId,
    canAcceptRenew:
      row.ledger.status === "active" &&
      row.ledger.nextSceneApproval === sceneId,
    ...(viewerId === row.gmId
      ? {
          ruling: {
            flaw: project.flawedDesign,
            mayHaveMishap: project.mishapCandidate,
            clockStart: project.clock,
            difficulty: project.plan.difficulty,
          },
        }
      : {}),
  };
}
function recipeOptions(
  powers: readonly Power[],
  source: "sheet" | "gm-library",
  level: number,
): InventionOptions["recipes"] {
  return powers.flatMap((power) => {
    if (
      !isInventionPowerId(power.id) ||
      typeof power.name !== "string" ||
      !power.name.trim() ||
      !Array.isArray(power.effects) ||
      !power.effects.length ||
      !Array.isArray(power.modifiers) ||
      power.alternatives?.length
    )
      return [];
    try {
      const evaluations = getPowerLimitEvaluations(power, level);
      if (evaluations.some((effect) => inventionEffectNeedsReview(effect, level))) return [];
      const attackBonuses = evaluations.flatMap((effect) => {
        return effect.status !== "not-evaluable" || effect.reason !== "attack-profile"
          ? []
          : [
              {
                effectId: effect.effectId,
                label:
                  power.effects.find(({ id }) => id === effect.effectId)
                    ?.name ?? effect.effectId,
              },
            ];
      });
      return [{ id: power.id, name: power.name, source, attackBonuses }];
    } catch {
      return [];
    }
  });
}

async function readEncounter(
  db: FirebaseFirestore.Firestore,
  user: NonNullable<Awaited<ReturnType<typeof verifyRequest>>>,
  tx: FirebaseFirestore.Transaction,
  ref: FirebaseFirestore.DocumentReference,
) {
  const doc = await tx.get(ref);
  if (!doc.exists) return notFound();
  await assertTableAccess(db, tx, doc.data(), user, () => new EncounterRouteHttpError(404, "Encontro não encontrado."));
  return mapStoredEncounter(doc.id, doc.data() ?? {});
}

export async function GET(request: Request, { params }: Context) {
  const user = await verifyRequest(request);
  if (!user) return respond({ message: "Autenticação necessária." }, 401);
  const search = new URL(request.url).searchParams;
  const actorId = search.get("actorId");
  if (!isAssessmentParticipantId(actorId))
    return respond({ message: "Escolha o personagem." }, 400);
  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const result = await db.runTransaction(async (tx) => {
      const current = await readEncounter(
        db, user, tx,
        db.collection("encounters").doc(encounterId),
      );
      const { ownerId, sheetId } = participant(current, actorId);
      const isGm = isEncounterReferee(current, user.uid, user.isAdministrator);
      if (!isGm && ownerId !== user.uid) return notFound();
      const sheetRef = db
        .collection("users")
        .doc(ownerId)
        .collection("characters")
        .doc(sheetId);
      const [doc, sheet] = await Promise.all([
        tx.get(ledgerRef(db, current.adminId, ownerId, sheetId)),
        tx.get(sheetRef),
      ]);
      if (!sheet.exists) return notFound();
      const character = mapFirestoreToCharacter(sheet.id, sheet.data() ?? {});
      if (character.id !== sheetId || character.userId !== ownerId)
        return notFound();
      const row = doc.exists ? (doc.data() as Stored) : null;
      const sameActor =
        row?.gmId === current.adminId &&
        row.ownerId === ownerId &&
        row.ledger.sheetId === sheetId &&
        row.ledger.project.ownerId === ownerId &&
        row.ledger.project.gmId === current.adminId;
      const invention = sameActor ? view(row, user.uid, encounterId) : null;
      if (!isGm || search.get("options") !== "1" || invention)
        return { invention };
      const methods = (["inventor", "artifice", "ritualista"] as const).filter(
        (id) => hasPositiveAdvantage(character.advantages, id),
      );
      if (!methods.length)
        return { invention, options: { methods, recipes: [] } };
      const library = await tx.get(
        db
          .collection("users")
          .doc(current.adminId)
          .collection("powers")
          .limit(30),
      );
      const libraryPowers = library.docs.flatMap((snap) => {
        const data = snap.data();
        return data.id === snap.id ? [data as Power] : [];
      });
      const powerLevel = character.status.powerLevel;
      return {
        invention,
        options: {
          methods,
          recipes: [
            ...recipeOptions(character.powers, "sheet", powerLevel),
            ...recipeOptions(libraryPowers, "gm-library", powerLevel),
          ],
        },
      };
    });
    return respond(result);
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  const user = await verifyRequest(request);
  if (!user) return respond({ message: "Autenticação necessária." }, 401);
  let command;
  try {
    command = parseInventionCommand(await request.json());
  } catch {
    return respond({ message: "Comando de projeto inválido." }, 400);
  }
  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const encounterRef = db.collection("encounters").doc(encounterId);
    const projectId = randomUUID();
    const dice: number[] = [];
    const result = await db.runTransaction(async (tx) => {
      const current = await readEncounter(db, user, tx, encounterRef);
      if (current.state.standaloneAdventure?.paused)
        throw new EncounterRouteHttpError(409, "Ative este mapa na aventura antes de alterá-lo.");
      const { ownerId, sheetId } = participant(current, command.actorId);
      const ownerCommand =
        command.action === "accept-rush" || command.action === "accept-renew";
      if ((ownerCommand ? user.uid !== ownerId : !isEncounterReferee(current, user.uid, user.isAdministrator)))
        throw new EncounterRouteHttpError(
          403,
          ownerCommand
            ? "Só o dono pode autorizar o gasto."
            : "Só o mestre pode adjudicar o projeto.",
        );
      const ref = ledgerRef(db, current.adminId, ownerId, sheetId);
      const snapshot = await tx.get(ref);
      const row = snapshot.exists ? (snapshot.data() as Stored) : null;
      if (
        row &&
        (row.ownerId !== ownerId ||
          row.gmId !== current.adminId ||
          row.ledger.sheetId !== sheetId ||
          row.ledger.project.ownerId !== ownerId ||
          row.ledger.project.gmId !== current.adminId)
      )
        return notFound();
      if (
        "projectId" in command &&
        row?.ledger.project.id !== command.projectId
      )
        return notFound();
      const audit = await prepareCombatAudit(tx, encounterRef, current, { state: current.state, session: current.session },
        user, "invention-" + command.action, request, command,
        (status, message) => new EncounterRouteHttpError(status, message), { privateRecord: true });
      if (command.action === "discard") {
        await assertAccountsNotUnderErasure(db, [user.uid], tx);
        tx.delete(ref);
        if (row) audit.record({}, true);
        return { invention: null };
      }
      if (
        current.status !== "active" ||
        !current.session ||
        command.expectedVersion !== current.version
      )
        throw new EncounterRouteHttpError(
          409,
          "Encontro ou turno mudou; atualize o projeto.",
        );
      await assertAccountsNotUnderErasure(
        db,
        [user.uid, ownerId, current.adminId, ...current.participantUserIds],
        tx,
      );
      const sheetDoc = await tx.get(
        db
          .collection("users")
          .doc(ownerId)
          .collection("characters")
          .doc(sheetId),
      );
      if (!sheetDoc.exists) return notFound();
      const sheet = mapFirestoreToCharacter(sheetDoc.id, sheetDoc.data() ?? {});
      if (sheet.id !== sheetId || sheet.userId !== ownerId) return notFound();

      let recipeTemplate: Power | undefined;
      if ("source" in command && command.source === "gm-library") {
        const power = await tx.get(
          db
            .collection("users")
            .doc(current.adminId)
            .collection("powers")
            .doc(command.powerId),
        );
        const data = power.data();
        if (
          !power.exists ||
          data?.id !== power.id ||
          !Array.isArray(data?.effects) ||
          !Array.isArray(data?.modifiers)
        )
          return notFound();
        recipeTemplate = data as Power;
      }
      const ledger = row && { ...row.ledger, actorId: command.actorId };
      try {
        let index = 0;
        const updated = applyInventionCommand(
          {
            encounter: current.state,
            session: current.session,
            actorId: command.actorId,
            sheet,
            gmId: current.adminId,
            actorUid: user.uid,
            sceneId: encounterId,
            recipeTemplate,
          },
          ledger,
          "source" in command ? { ...command, id: projectId } : command,
          audit.roll(() => {
            const slot = index++;
            return (dice[slot] ??= randomInt(1, 21));
          }),
        );
        const next = { ownerId, gmId: current.adminId, ledger: updated.ledger };
        if (updated.ledger !== ledger) tx.set(ref, next);
        const patch = updated.session !== current.session
          ? { session: updated.session, version: current.version + 1, updatedAt: new Date() } : undefined;
        if (patch) tx.update(encounterRef, patch);
        audit.record(patch ?? {}, updated.ledger !== ledger);
        // Completion may change only the private project ledger, without
        // changing the table version. The owning GM is the only viewer of the
        // private ruling, so never put this check in the shared roll stream.
        const presentationD20 = current.tabletop && user.uid === current.adminId &&
          command.action === "complete" && index === 1 && tabletopDiceAvailable() &&
          validD20Faces([dice[0]]) ? dice[0] : undefined;
        return { invention: view(next, user.uid, encounterId), ...(presentationD20 === undefined ? {} : { presentationD20 }) };
      } catch (error) {
        throw new EncounterRouteHttpError(
          409,
          error instanceof Error
            ? error.message
            : "A etapa não está disponível.",
        );
      }
    });
    return respond(result);
  } catch (error) {
    return failure(error);
  }
}
