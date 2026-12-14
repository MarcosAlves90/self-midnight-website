import { planInventionPurchase } from "@/modules/encounter-session-state/application/invention-acquisition";
import { projectCampaignVehicleFunding } from "@/services/repository/campaign-repo";
import type { CharacterAsset } from "@/modules/character-assets";
import type { CampaignVehicleFundingRecord } from "@/modules/campaigns";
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
import { inspectInventionRecipe, inventionRecipeReview } from "@/modules/encounter-session-state/application/invention-recipe";
import type {
  InventionView,
  InventionOptions,
} from "@/modules/encounter-session-state/application/invention-response";
import { projectInventionForOwner } from "@/modules/advantages/domain/invention-project";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed, InterposePendingError } from "@/modules/encounter-state/domain/interpose-mutation-policy";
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
function view(row: Stored, viewerId: string, sceneId: string, sheetVersion?: number, powerLevel?: number): InventionView {
  const project = row.ledger.project;
  let review;
  if (viewerId === row.gmId && row.ledger.status === "recipe-draft" && powerLevel !== undefined) {
    try { review = inspectInventionRecipe(row.ledger.build, powerLevel); }
    catch { /* The explicit approve action rechecks the current limits. */ }
  }
  return {
    stage: row.ledger.status,
    ...(review ? { recipeAttackReview: review.attackBonuses, recipeReview: inventionRecipeReview(review.build) } : {}),
    project: projectInventionForOwner(project, viewerId),
    thisScene: !row.ledger.purchased && project.usedInScene === sceneId && project.phase === "spent",
    ...(row.ledger.purchased ? { purchased: row.ledger.purchased }
      : row.ledger.approvedPurchase ? { purchaseOffer: row.ledger.approvedPurchase, sheetVersion } : {}),
    ...(viewerId === row.gmId && !row.ledger.purchased &&
        row.ledger.status === "active" && project.method !== "ritualista" && !project.flawedDesign &&
        (project.phase === "ready" || project.phase === "spent") ? { canOfferPurchase: true as const } : {}),
    canAcceptRush:
      row.ledger.status === "rush-offer" && row.ledger.sceneId === sceneId,
    ...(row.ledger.status === "rush-offer" && row.ledger.draftRushRevision !== undefined
      ? { draftRushRevision: row.ledger.draftRushRevision } : {}),
    canAcceptRenew:
      !row.ledger.purchased && row.ledger.status === "active" &&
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
    if (!isInventionPowerId(power.id) || typeof power.name !== "string" || !power.name.trim()) return [];
    const choices = Array.isArray(power.alternatives) && power.alternatives.length
      ? [power.id, ...power.alternatives.map(({ id }) => id)] : [undefined];
    return choices.flatMap((modeId) => {
      try {
        const { recipe, attackBonuses } = inspectInventionRecipe(power, level, modeId);
        return [{ id: power.id, name: recipe.label, source, attackBonuses, points: recipe.auditedPowerPointCost,
          ...(modeId === undefined ? {} : { modeId }) }];
      } catch {
        return [];
      }
    });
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
      const invention = sameActor ? view(row, user.uid, encounterId, character.version, character.status.powerLevel) : null;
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
      if (current.tabletop && (command.action === "submit-recipe" || command.action === "purchase-permanent") &&
          !current.state.participants[command.actorId]?.position)
        throw new EncounterRouteHttpError(409, "Posicione a ficha na Mesa antes de usar a oficina.");
      const ownerCommand =
        command.action === "accept-rush" || command.action === "decline-rush" || command.action === "accept-renew" || command.action === "purchase-permanent" || command.action === "submit-recipe";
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
      if (command.action === "purchase-permanent" && row?.ledger.purchased) {
        if (row.ledger.purchased.points !== command.expectedPoints || row.ledger.purchased.mode !== command.expectedMode)
          throw new EncounterRouteHttpError(409, "O projeto já foi adquirido por outro orçamento.");
        return { invention: view(row, user.uid, encounterId) };
      }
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
      const sheetRef = db.collection("users").doc(ownerId).collection("characters").doc(sheetId);
      const sheetDoc = await tx.get(sheetRef);
      if (!sheetDoc.exists) return notFound();
      const sheet = mapFirestoreToCharacter(sheetDoc.id, sheetDoc.data() ?? {});
      if (sheet.id !== sheetId || sheet.userId !== ownerId) return notFound();

      if (command.action === "purchase-permanent") {
        assertEncounterMutationAllowed(current.state);
        if (current.session.participants[command.actorId]?.kind !== "character") return notFound();
        const approved = row?.ledger.approvedPurchase;
        if (!row || !approved || row.ledger.status !== "active" || approved.points !== command.expectedPoints ||
            approved.mode !== command.expectedMode ||
            sheet.version !== command.expectedSheetVersion || !Number.isSafeInteger(sheet.version + 1))
          throw new EncounterRouteHttpError(409, "Atualize o orçamento aprovado e a versão da ficha.");
        const raw = sheetDoc.data() ?? {};
        const funding: CampaignVehicleFundingRecord[] =
          Array.isArray(raw.campaignVehicleFunding) ? raw.campaignVehicleFunding : [];
        const projected = projectCampaignVehicleFunding(sheet, funding);
        try {
          if (!hasPositiveAdvantage(sheet.advantages, row.ledger.project.method))
            throw new Error("A vantagem de criação não está mais na ficha.");
          const plan = planInventionPurchase({
            powerLevel: projected.status.powerLevel,
            extraPoints: projected.status.extraPoints,
            awardedPowerPoints: projected.awardedPowerPoints,
            attributes: projected.attributes,
            constructProfile: projected.constructProfile,
            defenses: projected.defenses ?? { aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0 },
            skills: projected.skills,
            advantages: projected.advantages,
            powers: projected.powers,
            assets: projected.assets,
          }, row.ledger.project, row.ledger.build, approved);
          const assets: CharacterAsset[] = Array.isArray(raw.assets) ? raw.assets : [];
          const powers: Power[] = Array.isArray(raw.powers) ? raw.powers : [];
          if (assets.some(({ id }) => id === plan.asset.id) || powers.some(({ id }) => id === plan.power.id))
            throw new Error("Este dispositivo já consta na ficha.");
          const next: Stored = { ...row, ledger: { ...row.ledger, purchased: plan.quote } };
          const patch = { version: current.version + 1, updatedAt: new Date() };
          tx.update(sheetRef, { assets: [...assets, plan.asset], powers: [...powers, plan.power],
            version: sheet.version + 1, updatedAt: new Date() });
          tx.update(encounterRef, patch);
          tx.set(ref, next);
          audit.record(patch, true);
          return { invention: view(next, user.uid, encounterId, sheet.version + 1) };
        } catch (error) {
          throw new EncounterRouteHttpError(409, error instanceof Error ? error.message : "A aquisição não está disponível.");
        }
      }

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
          "source" in command || command.action === "submit-recipe" ? { ...command, id: projectId } : command,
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
        return { invention: view(next, user.uid, encounterId, sheet.version, sheet.status.powerLevel), ...(presentationD20 === undefined ? {} : { presentationD20 }) };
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
