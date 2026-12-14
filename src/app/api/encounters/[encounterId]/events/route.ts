import { applyDeviceProtectionLoan } from "@/modules/asset-uses/domain/device-protection-loan";
import { lendCertifiedDeviceProtection } from "@/modules/asset-uses/application/lend-certified-device-protection";
import { attemptEquipmentRepair } from "@/modules/equipment-repair/application/attempt-equipment-repair";
import { SessionEquipmentRejected } from "@/modules/character-assets/domain/session-equipment";
import { projectPrivateAdjudicationDice, projectOwnDisarmDice, projectOwnAttackDice, projectOwnAttackWithRecoilDice, projectOwnSingleCheckDice, scheduleOwnDice, type OwnDice } from "../../actor-attack-dice";
import { publishInitiativeDice } from "../../initiative-dice";
import { captureDiceSharingAtRoll } from "../../tabletop-dice-receipts";
import type { ResolvedInitiativeDice } from "@/modules/encounter-state/domain/initiative";
import { isPublishedDiceEvent, projectPublishedEventDice, publishVehicleDice } from "../../published-event-dice";
import { prepareTabletopCommitAudit, tabletopAuditEnabled } from "../../tabletop-audit-journal";
import { TabletopPositionLockError, assertEncounterAnchorsUnchanged } from "@/modules/encounter-state/domain/encounter-state";
import { TabletopError } from "@/services/repository/tabletop-roster";
import { expireEncounterReady } from "@/modules/encounter-state/domain/ready-maneuver";
import { readGmTabletopParticipantSheet, readEligibleGmTabletopSheet, readOptionalGmTabletopSheet, resolveTabletopGmActiveSheet, TABLETOP_GM_SHEET_UNAVAILABLE } from "@/lib/tabletop-gm-active-sheet";
import { allowsTableAccess, assertTableAccess } from "../../private-table-access";
import { preserveDeferredHostedTraits, settleHostedEnhancedTraitSession, type ScopedGmTraits } from "../../hosted-enhanced-traits";
import { setEncounterSecondChanceApproval } from "@/modules/encounter-state/domain/second-chance-approvals";
import { settleHostedImmortality } from "../../hosted-immortality";
import { getImmortalityTimelineChange } from "@/modules/encounter-session-state/application/settle-encounter-immortality";
import { executeEncounterAid } from "@/modules/encounter-session-state/application/execute-encounter-aid";
import { canManageEncounter } from "@/services/repository/encounter-repo";
import { applyPresentOrRetiredSummonCommand, startSceneSummon } from "@/modules/encounter-session-state/application/execute-scene-summon";
import { readSceneControlProfile } from "@/modules/power-uses/domain/scene-control-profile";
import { campaignFromDocument } from "@/app/api/campaigns/campaign-api";
import { canBindPrepToEncounter, type NpcTemplate } from "@/modules/gm-prep/prep";
import { executeSceneVariable } from "@/modules/encounter-session-state/application/execute-scene-variable";
import { executeSceneEnvironment } from "@/modules/encounter-session-state/application/execute-scene-environment";
import { getImposedActionConditions } from "@/modules/session-state/domain/session-agency";
import { executeSceneAgency } from "@/modules/encounter-session-state/application/execute-scene-agency";
import { executeFinishingAttack } from "@/modules/encounter-session-state/application/execute-finishing-attack";
import { executeSlamAttack } from "@/modules/encounter-session-state/application/execute-slam-attack";
import { executeEncounterRecover } from "@/modules/encounter-session-state/application/execute-encounter-recover";
import { executeLuckBestow } from "@/modules/encounter-session-state/application/execute-luck-bestow";
import { executeDeflect } from "@/modules/encounter-session-state/application/execute-deflect";
import { executePersonalForm } from "@/modules/encounter-session-state/application/execute-personal-form";
import { executeSustainedObjectAction, isSustainedObjectAction } from "@/modules/encounter-session-state/application/execute-sustained-object-action";
import { reconcileSustainedEncounterEffects } from "@/modules/encounter-session-state/application/reconcile-sustained-personal-effects";
import { executeEnhancedTrait } from "@/modules/encounter-session-state/application/execute-enhanced-trait";
import { executePersonalSize } from "@/modules/encounter-session-state/application/execute-personal-size";
import { executeContextualAdvantage, getContextualAdvantageRelatedParticipants } from "@/modules/encounter-session-state/application/execute-contextual-advantage";
import { assertTabletopEncounterActorAuthorized, getGmActiveSheetActorId, isContextualAdvantageCommand } from "@/modules/encounter-state/application/encounter-event-policy";
import { manageMovementEffect } from "@/modules/encounter-session-state/application/manage-movement-effect";
import { resolveConfiguredInterposerIds } from "@/modules/encounter-session-state/application/interpose-damage";
import { executeWakeSleeper, rollWakeHearing } from "@/modules/encounter-session-state/application/execute-wake-sleeper";
import { resolveRoundMoribund } from "@/modules/encounter-session-state/application/resolve-round-moribund";
import { EncounterActionBudgetError } from "@/modules/encounter-state/domain/encounter-state";
import { prepareOpeningCombatSession } from "@/modules/encounter-session-state/application/apply-opening-surprise";
import { advanceEncounterRoundDurations, settleEncounterAfterDelay } from "@/modules/encounter-session-state/domain/advance-encounter-turn";
import { pruneEncounterConcentration } from "@/modules/encounter-session-state/application/prune-encounter-concentration";
import { manageNullifyConcentration } from "@/modules/encounter-session-state/application/manage-nullify-concentration";
import { manageWeakenConcentration } from "@/modules/encounter-session-state/application/manage-weaken-concentration";
import { executeReadyCommand, getReadyMovementDestination } from "@/modules/encounter-session-state/application/execute-ready-command";
import { getGrabCommandTargetId } from "@/modules/encounter-session-state/application/parse-grab-input";
import { resolveGrabCommandState } from "@/modules/encounter-session-state/application/execute-grab-from-sheets";
import { executeFeint } from "@/modules/encounter-session-state/application/execute-feint";
import { assertAccountNotUnderErasure, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { executeTreatmentRevive } from "@/modules/encounter-session-state/application/execute-treatment-revive";
import {
  assertEncounterMutationAllowed,
  InterposePendingError,
} from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { createHash, randomInt } from "node:crypto";
import {
  ConcentrationAfflictionError,
  manageAfflictionConcentration,
} from "@/modules/encounter-session-state/application/manage-affliction-concentration";
import { executeProtectionCommand } from "@/modules/power-uses/domain/maintained-protection";
import { resolveEncounterVehicleCollision } from "@/modules/encounter-session-state/application/resolve-vehicle-collision";
import { SessionActionRestrictionError } from "@/modules/session-state/domain/session-action-restriction";
import { after, NextResponse } from "next/server";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { resolveCharacterTeleport } from "@/modules/encounter-session-state/application/execute-character-teleport";
import { executeCharacterLeap } from "@/modules/encounter-session-state/application/execute-character-leap";
import { executeDrawSessionWeapon } from "@/modules/encounter-session-state/application/execute-draw-session-weapon";
import { executeSwitchAlternateEquipment } from "@/modules/encounter-session-state/application/execute-switch-alternate-equipment";
import { executeTripManeuver } from "@/modules/encounter-session-state/application/execute-trip-maneuver";
import { executeSceneObjectAttack } from "@/modules/encounter-session-state/application/execute-scene-object-attack";
import { executeDefenseWeaponReaction } from "@/modules/encounter-session-state/application/execute-defense-weapon-reaction";
import { executeRedirectAttack } from "@/modules/encounter-session-state/application/execute-redirect-attack";
import { executeTakedown } from "@/modules/encounter-session-state/application/execute-takedown";
import { canOfferTabletopHeroRecovery } from "@/modules/encounter-state/application/tabletop-hero-recovery";
import { hasPendingTabletopFatigueChoice } from "@/modules/encounter-state/application/tabletop-fatigue-choice";
import { getTabletopReactionWindowActors } from "@/modules/encounter-state/application/tabletop-reaction-scope";
import { getDefendedWeaponWindow } from "@/modules/encounter-state/domain/defended-weapon-window";
import { executeBasicMoveObject } from "@/modules/encounter-session-state/application/execute-basic-move-object";
import { executeTerrainMovement } from "@/modules/encounter-session-state/application/execute-terrain-movement";
import { executeMoveByAction } from "@/modules/encounter-session-state/application/execute-move-by-action";
import {
  executeUnarmedDisarm,
  getUnarmedDisarmTarget,
} from "@/modules/encounter-session-state/application/execute-unarmed-disarm";
import { resolveEncounterExtraAction } from "@/modules/encounter-session-state/application/resolve-encounter-extra-action";
import {
  captureEncounterArchiveOutcome,
  prepareEncounterArchiveCapture,
} from "@/lib/encounter-archive/storage";
import { getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";
import {
  applyEncounterEvent,
  assertEncounterEventAuthorized,
  getActiveEncounterParticipantIdForUser,
  getEncounterParticipantUserId,
  isEncounterSessionEvent,
  isEncounterConstructCommand,
  startEncounterStateWithInitiative,
  type EncounterEvent,
  type EncounterEventCommand,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  advanceEncounterTurn,
  executeAlternateVehicleDeployment,
  executeEncounterConstructCommand,
  ConstructCommandError,
  executeSeizeInitiative,
  executeStandUp,
  executeDropProne,
  type ExecuteStandUpResult,
} from "@/modules/encounter-session-state";
import { applySessionEvent } from "@/modules/session-state";
import { executeExtraEffortAfflictionResistance } from "@/modules/encounter-session-state/application/execute-extra-effort-affliction-resistance";
import { executeHeroPointRecovery } from "@/modules/hero-point-uses";
import type {
  AfflictionRecoverySaveRequest,
  CloudAreaSchedule,
} from "@/modules/power-uses";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { parseEncounterEvent } from "../../encounter-api";
import { assertLiveCampaignRemoteVehicle } from "../../campaign-remote-vehicle";
import {
  mapStoredEncounter,
  serializeEncounter,
} from "../../encounter-document";

export const runtime = "nodejs";

class EncounterHttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function verifyRequest(request: Request) {
  const header = request.headers.get("Authorization");
  if (!header?.startsWith("Bearer ")) return null;
  try {
    const decoded = await verifyIdToken(header.slice("Bearer ".length).trim());
    return { uid: decoded.uid, isAdministrator: decoded.admin === true };
  } catch {
    return null;
  }
}

function hashText(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function createEncounterRecoveryRoller(seed: number) {
  return (recovery: AfflictionRecoverySaveRequest): number => {
    const key = [
      seed,
      recovery.actorId,
      recovery.targetId,
      recovery.power.id,
      recovery.effectId,
    ].join(":");
    return (hashText(key) % 20) + 1;
  };
}

function createEncounterCloudRoller(seed: number) {
  return (schedule: CloudAreaSchedule): number => {
    const key = [seed, schedule.id, schedule.dueTurnKey].join(":");
    return (hashText(key) % 20) + 1;
  };
}

function createEncounterScheduledRoller(seed: number, check: string) {
  let index = 0;
  return () => (hashText(`${seed}:${check}:${index++}`) % 20) + 1;
}

function createEncounterInitiativeRoller(seed: number) {
  let index = 0;
  return () => (hashText(`${seed}:${index++}`) % 20) + 1;
}

/** Firestore snapshots alone cannot validate other players' private sheets.
 * Rehydrate the active sources server-side and return only the visible encounter.
 */
export async function GET(request: Request, { params }: { params: Promise<{ encounterId: string }> }) {
  const user = await verifyRequest(request);
  if (!user) return NextResponse.json({ message: "Usuário não autenticado" }, { status: 401 });
  const { encounterId } = await params;
  const db = getAdminDb();
  const document = await db.runTransaction(async (transaction) => {
    await assertAccountNotUnderErasure(db, user.uid, transaction);
    const snap = await transaction.get(db.collection("encounters").doc(encounterId));
    if (!snap.exists) return null;
    if (!await allowsTableAccess(db, transaction, snap.data(), user)) return null;
    const current = mapStoredEncounter(snap.id, snap.data() ?? {});
    if (!canManageEncounter(current, user.uid, user.isAdministrator) &&
        !current.participantUserIds.includes(user.uid)) return null;
    return current.session ? { ...current, session: await settleHostedEnhancedTraitSession(db, transaction, current, current.session) } : current;
  });
  if (!document) return NextResponse.json({ message: "Encontro não encontrado" }, { status: 404 });
  return NextResponse.json({ encounter: serializeEncounter(document) }, {
    headers: { "Cache-Control": "private, no-store" },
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

  let event: EncounterEventCommand;
  try {
    event = parseEncounterEvent(await request.json());
  } catch (cause) {
    return NextResponse.json(
      { message: cause instanceof Error ? cause.message : "Entrada inválida" },
      { status: 400 },
    );
  }

  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const reference = db.collection("encounters").doc(encounterId);
    // Firestore may retry a transaction callback. Seed recovery rolls once per
    // HTTP event so retrying the same turn advance cannot reroll Affliction.
    const recoveryRollSeed =
      event.type === "advance-turn" || event.type === "delay-turn"
        ? Math.floor(Math.random() * 0x1_0000_0000)
        : 0;
    const initiativeRollSeed =
      event.type === "start-encounter"
        ? Math.floor(Math.random() * 0x1_0000_0000)
        : 0;
    // Keep a maneuver roll stable if Firestore retries the transaction.
    const vehicleManeuverRoll =
      event.type === "vehicle-maneuver"
        ? Math.floor(Math.random() * 20) + 1
        : undefined;
    // Keep the free Acrobatics check stable if Firestore retries this event.
    const standUpRoll =
      event.type === "stand-up" && event.method === "acrobatics"
        ? Math.floor(Math.random() * 20) + 1
        : undefined;
    // Keep both opposed rolls and the possible tie-break stable across retries.
    const vehiclePursuitRolls =
      event.type === "resolve-vehicle-pursuit"
        ? ([
            Math.floor(Math.random() * 20) + 1,
            Math.floor(Math.random() * 20) + 1,
            Math.floor(Math.random() * 20) + 1,
          ] as const)
        : undefined;
    let extraEffortResistanceRoll: number | undefined;
    let recoverAfflictionRoll: number | undefined;
    let wakeHearingRoll: number | undefined;
    const slamRolls: number[] = [];
    const concentrationDice: number[] = [];
    const disarmDice: number[] = [];
    const tripDice: number[] = [];
    const combatManeuverDice: number[] = [];
    const contextualAdvantageRolls: number[] = [];
    let treatmentReviveDie: number | undefined;
    const repairDice: number[] = [];
    const collisionRolls: number[] = [];
    let summonInitiative: number | undefined;
    const execution = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, user.uid, transaction);
      const snapshot = await transaction.get(reference);
      if (!snapshot.exists)
        throw new EncounterHttpError(404, "Encontro não encontrado");

      await assertTableAccess(db, transaction, snapshot.data(), user, () => new EncounterHttpError(404, "Encontro não encontrado"));
      const current = mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
      const canReferee = canManageEncounter(current, user.uid, user.isAdministrator);
      if (current.state.standaloneAdventure && event.type === "remove-participant" &&
          current.state.participants[event.participantId]?.characterId)
        throw new EncounterHttpError(409, "A ficha permanece no histórico desta aventura. Use outro mapa para mudar o grupo.");
      if (current.tabletop && event.type === "add-participant")
        throw new EncounterHttpError(403, "Adicione a ficha pelo painel da mesa.");
      if (current.tabletop && event.type === "start-encounter" &&
          !Object.values(current.state.participants).some((entry) => entry.kind !== "object"))
        throw new EncounterHttpError(409, "Adicione ao menos uma ficha à mesa antes de iniciar.");

      await assertAccountsNotUnderErasure(db, current.participantUserIds, transaction);
      if (current.status !== "active") {
        throw new EncounterHttpError(409, "O encontro não está ativo");
      }

      if (
        canReferee || current.participantUserIds.includes(user.uid)
      ) {
        assertEncounterMutationAllowed(current.state);
      }

      const gmSheetActor = getGmActiveSheetActorId(event);
      const gmActiveSheetParticipantId = canReferee && gmSheetActor && "expectedVersion" in event
        ? await resolveTabletopGmActiveSheet(
          db, transaction, current, user.uid, gmSheetActor, event.expectedVersion,
        ) ?? undefined
        : undefined;
      const windowActors = canReferee && current.tabletop ? getTabletopReactionWindowActors(current.state, current.version) : {};
      const reactionActorId = event.type === "takedown-attack" && windowActors[event.type] === event.actorId ? event.actorId
        : event.type === "redirect-attack" && windowActors[event.type] === event.tricksterId ? event.tricksterId
        : event.type === "weapon-defense-reaction" && windowActors[event.type] === event.defenderId ? event.defenderId
        : event.type === "counter-disarm" && windowActors[event.type] === event.participantId ? event.participantId
        : event.type === "set-extra-effort-fatigue-recovery" && canReferee && current.tabletop &&
          hasPendingTabletopFatigueChoice(current, event.participantId) ? event.participantId
        : event.type === "deploy-alternate-vehicle" && canReferee && current.tabletop &&
          current.state.started && current.session?.participants[event.participantId]?.kind === "character"
          ? event.participantId
        : event.type === "recover-hero-point" && canReferee &&
          canOfferTabletopHeroRecovery(current, event.participantId, event.conditionInstanceId)
          ? event.participantId : undefined;
      const gmReaction = reactionActorId && current.state.participants[reactionActorId]?.userId !== user.uid &&
        "expectedVersion" in event && current.version === event.expectedVersion
        ? await readGmTabletopParticipantSheet(db, transaction, current, user.uid, reactionActorId)
        : null;
      const gmReactionSheetParticipantId = gmReaction?.participantId;
      try {
        assertTabletopEncounterActorAuthorized({
          tabletop: current.tabletop,
          actorId: user.uid,
          isAdministrator: canReferee,
          adminId: current.adminId,
          participantUserIds: current.participantUserIds,
          state: current.state,
          event,
          gmActiveSheetParticipantId, gmReactionSheetParticipantId,
        });
      } catch (cause) {
        throw new EncounterHttpError(403, cause instanceof Error ? cause.message : "Evento não autorizado");
      }

      const prepareAudit = async () => {
        if (!current.tabletop || !tabletopAuditEnabled()) return undefined;
        const subjects = new Set<string>();
        for (const [key, value] of Object.entries(event)) {
          if (typeof value === "string" && key.endsWith("Id") &&
              Object.hasOwn(current.state.participants, value)) subjects.add(value);
          if (key.endsWith("Ids") && Array.isArray(value))
            for (const id of value) if (typeof id === "string" && Object.hasOwn(current.state.participants, id)) subjects.add(id);
        }
        return prepareTabletopCommitAudit(transaction, reference, { ...current }, snapshot.data() ?? {},
          { id: user.uid, role: canReferee ? "gm" : "player" }, { type: event.type, subjectIds: [...subjects],
            ...("participantId" in event && typeof event.participantId === "string" ? { participantId: event.participantId } : {}),
          }, request.headers.get("x-midnight-command-id"));
      };
      const audit = await prepareAudit();
      if (audit?.invalidRequestId) throw new EncounterHttpError(400, "Identificador de comando inválido.");
      if (audit?.duplicate) throw new EncounterHttpError(409, "Este comando já foi registrado.");
      // Read consent inside the authoritative transaction, before token/turn
      // changes. A delayed presentation cannot grant consent retroactively.
      const sharingAtRoll = current.tabletop === true && canReferee === true &&
        (event.type === "start-encounter" || isPublishedDiceEvent(event)) &&
        await captureDiceSharingAtRoll(transaction, reference, user.uid);
      const writeEncounter = (fields: FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>) => {
        audit?.capture(fields);
        transaction.update(reference, fields);
      };
      const faces: number[] = [];
      let diceCount = 0;
      const noteDie = (face: number) => {
        if (audit) {
          diceCount++;
          if (faces.length < 128) faces.push(face);
        }
        return face;
      };
      const observeRoll = <Args extends unknown[]>(draw: (...args: Args) => number) =>
        audit ? (...args: Args) => noteDie(draw(...args)) : draw;
      const initiativeDice: ResolvedInitiativeDice[] = [];
      let attackPresentation: OwnDice | undefined;
      let ownCheck: { subjectId: string; faces: number[] } | undefined;
      const recordOwnCheck = (face: number, subjectId: string) => {
        if (current.tabletop) {
          ownCheck ??= { subjectId, faces: [] };
          // Keep one overflow marker, so a future unclassified path is
          // rejected instead of accidentally publishing a partial result.
          if (ownCheck.faces.length < 3) ownCheck.faces.push(face);
        }
      };
      const observeOwnCheck = (face: number, subjectId: string) => {
        recordOwnCheck(face, subjectId);
        return noteDie(face);
      };
      const applyCommand = async () => {
      if ((event.type === "advance-turn" || event.type === "delay-turn") && current.session &&
          current.state.activeParticipantId &&
          getImposedActionConditions(current.session, current.state.activeParticipantId).length > 0 &&
          !canReferee)
        throw new EncounterHttpError(403, "Somente o mestre pode encerrar o turno sob controle.");

      const storedSession = current.session;
      // Some commands have a later session-aware authorization layer. The
      // early projection must not read sheets for an outsider, stale command,
      // or a command rejected by the ordinary policy.
      let canProjectBeforeAction = false;
      if (event.type !== "set-extra-effort-fatigue-recovery" && current.session &&
          (canReferee || current.participantUserIds.includes(user.uid)) &&
          (!("expectedVersion" in event) || event.expectedVersion === undefined || event.expectedVersion === current.version) &&
          (event.type !== "advance-turn" || !event.cloudReview || event.cloudReview.expectedVersion === current.version)) {
        try {
          assertEncounterEventAuthorized({
            tabletop: current.tabletop, actorId: user.uid, isAdministrator: canReferee,
            adminId: current.adminId, participantUserIds: current.participantUserIds, state: current.state, event,
            gmActiveSheetParticipantId, gmReactionSheetParticipantId,
          });
          canProjectBeforeAction = true;
        } catch {
          // Keep the command-specific denial or session-aware authorization below.
        }
      }
      const scopedGmId = gmActiveSheetParticipantId || gmReaction ? user.uid : undefined;
      const scopedTraits: ScopedGmTraits | undefined = scopedGmId ? { gmId: scopedGmId, deferred: new Map() } : undefined;
      if (canProjectBeforeAction && current.session)
        current.session = await settleHostedEnhancedTraitSession(db, transaction, current, current.session, scopedTraits);

      if (event.type === "advance-immortality-scene-clock" || event.type === "clear-immortality-limitation") {
        if (!canReferee)
          throw new EncounterHttpError(403, "Somente o mestre deste encontro pode adjudicar a Imortalidade.");
        if (!current.session || current.version !== event.expectedVersion)
          throw new EncounterHttpError(409, "O encontro mudou. Confirme a Imortalidade novamente.");
        try {
          const settled = await settleHostedImmortality(db, transaction, current, current.state, current.session,
            getImmortalityTimelineChange(event));
          const patch = { state: settled.encounter, session: settled.session, version: current.version + 1, updatedAt: new Date() };
          const document = { ...current, ...patch };
          await captureEncounterArchiveOutcome(db, transaction, current, document, user.uid, event.type);
          writeEncounter(patch);
          return { document, cloudAreaResolutions: [] };
        } catch (error) {
          throw new EncounterHttpError(409, error instanceof Error ? error.message : "Imortalidade indisponível.");
        }
      }

      if (event.type === "confirm-imposed-scene-action" || event.type === "manage-scene-transformation") {
        if (!canReferee)
          throw new EncounterHttpError(403, "Somente o mestre deste encontro pode adjudicar a condição.");
        if (!current.session || current.version !== event.expectedVersion)
          throw new EncounterHttpError(409, "A condição ou a versão do encontro mudou.");
        let state;
        try {
          state = executeSceneAgency(current.state, current.session, current.version, event, user.uid);
        } catch (error) {
          throw new EncounterHttpError(409, error instanceof Error ? error.message : "Não foi possível adjudicar a condição.");
        }
        const patch = { state, version: current.version + 1, updatedAt: new Date() };
        const document = { ...current, ...patch };
        await captureEncounterArchiveOutcome(db, transaction, current, document, user.uid, event.type);
        writeEncounter(patch);
        return { document, cloudAreaResolutions: [] };
      }

      if (event.type === "slam-attack" || event.type === "finishing-attack") {
        try {
          assertEncounterEventAuthorized({ actorId: user.uid, isAdministrator: canReferee,
            adminId: current.adminId, participantUserIds: current.participantUserIds, state: current.state, event });
        } catch (error) {
          throw new EncounterHttpError(403, error instanceof Error ? error.message : "Colisão não autorizada.");
        }
        if (!current.session || current.version !== event.expectedVersion)
          throw new EncounterHttpError(409, "O encontro mudou. Confira o ataque novamente.");
        try {
          const load = async (id: string) => {
            const participant = Object.hasOwn(current.state.participants, id) ? current.state.participants[id] : undefined;
            const owner = participant && getEncounterParticipantUserId(participant);
            if (!participant?.characterId || !owner || participant.kind === "object" ||
                (id !== gmActiveSheetParticipantId && owner !== current.adminId && !current.participantUserIds.includes(owner)))
              throw new Error("Ficha vinculada não encontrada.");
            const sheet = await transaction.get(db.collection("users").doc(owner).collection("characters").doc(participant.characterId));
            if (!sheet.exists) throw new Error("Ficha vinculada não encontrada.");
            return mapFirestoreToCharacter(sheet.id, sheet.data() ?? {});
          };
          const [actor, target] = await Promise.all([load(event.participantId), load(event.targetId)]);
          let index = 0;
          const roll = () => {
            const slot = index++;
            return noteDie(slamRolls[slot] ??= Math.floor(Math.random() * 20) + 1);
          };
          const observeAttack: NonNullable<Parameters<typeof executeSlamAttack>[7]> = (attack, recoil) => {
            if (current.tabletop) attackPresentation = projectOwnAttackWithRecoilDice(attack, event.participantId, recoil);
          };
          const result = event.type === "slam-attack"
            ? executeSlamAttack(current.state, current.session, current.version, event, actor, target, roll, observeAttack)
            : executeFinishingAttack(current.state, current.session, current.version, event, actor, target, roll, observeAttack);
          const resolved = reconcileSustainedEncounterEffects(result.encounter, result.session);
          const settled = await settleHostedImmortality(db, transaction, current, resolved.encounter, resolved.session);
          const patch = { state: settled.encounter, session: settled.session, version: current.version + 1, updatedAt: new Date() };
          const document = { ...current, ...patch };
          await captureEncounterArchiveOutcome(db, transaction, current, document, user.uid, event.type);
          writeEncounter(patch);
          return { document, cloudAreaResolutions: [] };
        } catch (error) {
          throw new EncounterHttpError(409, error instanceof Error ? error.message : "Colisão indisponível.");
        }
      }

      if (event.type === "recover-in-conflict") {
        try {
          assertEncounterEventAuthorized({ actorId: user.uid, isAdministrator: canReferee,
            adminId: current.adminId, participantUserIds: current.participantUserIds, state: current.state, event });
        } catch (error) {
          throw new EncounterHttpError(403, error instanceof Error ? error.message : "Recuperar não autorizado.");
        }
        if (!current.session || current.version !== event.expectedVersion)
          throw new EncounterHttpError(409, "O encontro mudou. Confira Recuperar novamente.");
        try {
          const participant = current.state.participants[event.participantId];
          let sheet;
          if (event.choice === "resistance" && participant?.characterId) {
            const owner = getEncounterParticipantUserId(participant);
            const character = await transaction.get(db.collection("users").doc(owner).collection("characters").doc(participant.characterId));
            if (character.exists) sheet = mapFirestoreToCharacter(character.id, character.data() ?? {});
          }
          const result = executeEncounterRecover(current.state, current.session, current.version, event,
            sheet, () => {
              const face = recoverAfflictionRoll ??= Math.floor(Math.random() * 20) + 1;
              return event.choice === "resistance" && participant && getEncounterParticipantUserId(participant) === user.uid
                ? observeOwnCheck(face, event.participantId) : noteDie(face);
            });
          const patch = { state: result.encounter, session: result.session, version: current.version + 1, updatedAt: new Date() };
          const document = { ...current, ...patch };
          await captureEncounterArchiveOutcome(db, transaction, current, document, user.uid, event.type);
          writeEncounter(patch);
          return { document, cloudAreaResolutions: [] };
        } catch (error) {
          throw new EncounterHttpError(409, error instanceof Error ? error.message : "Recuperar indisponível.");
        }
      }

      if (event.type === "roll-wake-hearing") {
        if (!canReferee) throw new EncounterHttpError(403, "Só o mestre pode testar o despertar.");
        if (!current.session || current.status !== "active" || current.version !== event.expectedVersion)
          throw new EncounterHttpError(409, "A cena mudou. Confira o som novamente.");
        const sleeper = Object.hasOwn(current.state.participants, event.participantId)
          ? current.state.participants[event.participantId] : undefined;
        if (!sleeper?.characterId) throw new EncounterHttpError(409, "O personagem precisa de uma ficha vinculada.");
        const owner = getEncounterParticipantUserId(sleeper);
        const row = await transaction.get(db.collection("users").doc(owner).collection("characters").doc(sleeper.characterId));
        if (!row.exists) throw new EncounterHttpError(409, "A ficha vinculada não está disponível.");
        let result;
        try {
          result = rollWakeHearing(current.state, current.session, event, mapFirestoreToCharacter(row.id, row.data() ?? {}),
            // The adjudicating GM alone may see this raw face; the table receives
            // only the ordinary wake result, not the private presentation.
            () => observeOwnCheck(wakeHearingRoll ??= randomInt(1, 21), event.participantId));
        } catch (error) {
          throw new EncounterHttpError(409, error instanceof Error ? error.message : "Teste de audição indisponível.");
        }
        const patch = { state: { ...current.state, lastWakeHearing: result.receipt },
          session: result.session, version: current.version + 1, updatedAt: new Date() };
        const document = { ...current, ...patch };
        await captureEncounterArchiveOutcome(db, transaction, current, document, user.uid, event.type);
        writeEncounter(patch);
        return { document, cloudAreaResolutions: [] };
      }

      if (event.type === "wake-sleeper") {
        if (!canReferee)
          throw new EncounterHttpError(403, "Só o mestre deste encontro pode confirmar o despertar.");
        if (!current.session || current.version !== event.expectedVersion)
          throw new EncounterHttpError(409, "O encontro mudou. Recarregue antes de confirmar o despertar.");
        let session;
        try {
          session = executeWakeSleeper(current.state, current.session, event);
        } catch (error) {
          throw new EncounterHttpError(409, error instanceof Error ? error.message : "Não foi possível despertar o personagem.");
        }
        const patch = { session, version: current.version + 1, updatedAt: new Date() };
        const document = { ...current, ...patch };
        await captureEncounterArchiveOutcome(db, transaction, current, document, user.uid, event.type);
        writeEncounter(patch);
        return { document, cloudAreaResolutions: [] };
      }

      if (event.type === "manage-affliction-concentration" || event.type === "manage-weaken-concentration" || event.type === "manage-nullify-concentration") {
        if (event.expectedVersion !== undefined && event.expectedVersion !== current.version)
          throw new EncounterHttpError(409, "O encontro mudou. Selecione a ficha novamente.");
        if (!current.session)
          throw new EncounterHttpError(
            409,
            "Este encontro não possui estado de combate persistido.",
          );
        try {
          let draw = 0;
          const concentrationInput = {
            state: current.state,
            session: current.session,
            userId: user.uid,
            adminId: current.adminId,
            scopedParticipantId: gmActiveSheetParticipantId,
            isAdministrator: canReferee,
            roller: () => {
              const index = draw++;
              return noteDie(concentrationDice[index] ??= randomInt(1, 21));
            },
            loadTargetCharacter: async (participantId: string) => {
              const target = Object.hasOwn(
                current.state.participants,
                participantId,
              )
                ? current.state.participants[participantId]
                : undefined;
              if (!target?.characterId) {
                throw new EncounterHttpError(
                  409,
                  "O alvo não possui ficha vinculada.",
                );
              }
              const ownerId = getEncounterParticipantUserId(target);
              const sheet = await transaction.get(
                db
                  .collection("users")
                  .doc(ownerId)
                  .collection("characters")
                  .doc(target.characterId),
              );
              if (!sheet.exists) {
                throw new EncounterHttpError(
                  409,
                  "A ficha vinculada ao alvo não foi encontrada.",
                );
              }
              const character = mapFirestoreToCharacter(
                sheet.id,
                sheet.data() ?? {},
              );
              if (
                character.id !== target.characterId ||
                character.userId !== ownerId
              ) {
                throw new EncounterHttpError(
                  409,
                  "A ficha vinculada ao alvo é inválida.",
                );
              }
              return character;
            },
          };
          const result = event.type === "manage-nullify-concentration"
            ? manageNullifyConcentration({ ...concentrationInput, event })
            : event.type === "manage-weaken-concentration"
              ? await manageWeakenConcentration({ ...concentrationInput, event })
              : await manageAfflictionConcentration({ ...concentrationInput, event });
          const document =
            result.state === current.state && result.session === current.session
              ? current
              : {
                  ...current,
                  ...result,
                  version: current.version + 1,
                  updatedAt: new Date(),
                };
          if (document !== current) {
            await captureEncounterArchiveOutcome(
              db,
              transaction,
              current,
              document,
              user.uid,
              event.type,
            );
            writeEncounter({
              ...result,
              version: document.version,
              updatedAt: document.updatedAt,
            });
          }
          return { document, cloudAreaResolutions: [] };
        } catch (cause) {
          if (cause instanceof ConcentrationAfflictionError)
            throw new EncounterHttpError(cause.status, cause.message);
          throw cause;
        }
      }

      if (isContextualAdvantageCommand(event)) {
        if (!canReferee)
          throw new EncounterHttpError(403, "Somente o mestre pode adjudicar esta vantagem.");
        if (!current.session || current.status !== "active" || current.version !== event.expectedVersion)
          throw new EncounterHttpError(409, "A versão ou sessão do encontro mudou.");
        try {
          const load = async (id: string) => {
            const participant = Object.hasOwn(current.state.participants, id) ? current.state.participants[id] : undefined;
            const ownerId = participant && getEncounterParticipantUserId(participant);
            if (!participant?.characterId || participant.kind === "object" || !ownerId)
              throw new Error("Ficha do participante não está vinculada.");
            const snapshot = await transaction.get(
              db.collection("users").doc(ownerId).collection("characters").doc(participant.characterId),
            );
            if (!snapshot.exists) throw new Error("Ficha vinculada não encontrada.");
            return mapFirestoreToCharacter(snapshot.id, snapshot.data() ?? {});
          };
          let index = 0;
          const mayAnimate = current.tabletop && (
            event.type === "daze" || event.type === "social-interaction" ||
            event.type === "connected-favor" || event.type === "fascinate"
          );
          const animationFaces: number[] = [];
          const roll = () => {
            const dieIndex = index++;
            const face = contextualAdvantageRolls[dieIndex] ??= Math.floor(Math.random() * 20) + 1;
            if (mayAnimate && animationFaces.length <= 128) animationFaces.push(face);
            return noteDie(face);
          };
          const relatedIds = getContextualAdvantageRelatedParticipants(event, current.state, current.session);
          const [actor, ...relatedSheets] = await Promise.all([load(event.participantId), ...relatedIds.map(load)]);
          const related = new Map(relatedIds.map((id, index) => [id, relatedSheets[index]]));
          const resolved = executeContextualAdvantage({
            encounter: current.state, session: current.session, event, actor, related, gmId: user.uid, roll,
          });
          if (mayAnimate)
            attackPresentation = projectPrivateAdjudicationDice(animationFaces, [event.participantId, ...relatedIds]);
          const data = {state: resolved.encounter, session: resolved.session, version: current.version + 1, updatedAt: new Date()};
          const document = { ...current, ...data };
          await captureEncounterArchiveOutcome(db, transaction, current, document, user.uid, event.type);
          writeEncounter(data);
          return { document, cloudAreaResolutions: [] };
        } catch (cause) {
          throw new EncounterHttpError(409, cause instanceof Error ? cause.message : "Vantagem indisponível.");
        }
      }

      if (event.type === "manage-device-protection-loan") {
        if (!current.tabletop || !canReferee) throw new EncounterHttpError(403, "Só o mestre pode adjudicar empréstimos na mesa.");
        if (!current.session || current.version !== event.expectedVersion)
          throw new EncounterHttpError(409, "A mesa mudou. Confira o Device novamente.");
        const loadSheet = async (participantId: string) => {
          const row = Object.hasOwn(current.state.participants, participantId)
            ? current.state.participants[participantId] : undefined;
          const ownerId = row && getEncounterParticipantUserId(row);
          if (!row?.position || !row.characterId || !ownerId || row.npcCampaignId)
            throw new EncounterHttpError(409, "Selecione fichas vinculadas e posicionadas nesta mesa.");
          const snap = await readEligibleGmTabletopSheet(db, transaction, user.uid, ownerId, row.characterId);
          return mapFirestoreToCharacter(snap.id, snap.data() ?? {});
        };
        const sources = event.operation === "lend" ? await Promise.all([
          loadSheet(event.participantId), loadSheet(event.borrowerId),
        ] as const) : undefined;
        let session;
        try {
          session = event.operation === "lend" && sources
            ? lendCertifiedDeviceProtection(current.session, event, ...sources)
            : applyDeviceProtectionLoan(current.session, event);
        } catch (cause) {
          throw new EncounterHttpError(409, cause instanceof Error ? cause.message : "Empréstimo indisponível.");
        }
        if (session === current.session) return { document: current, cloudAreaResolutions: [] };
        const data = { session, version: current.version + 1, updatedAt: new Date() };
        const document = { ...current, ...data };
        await captureEncounterArchiveOutcome(db, transaction, current, document, user.uid, event.type);
        writeEncounter(data);
        return { document, cloudAreaResolutions: [] };
      }

      if (event.type === "attempt-equipment-repair") {
        if (!canReferee) throw new EncounterHttpError(403, "Só o mestre pode adjudicar reparos de equipamento.");
        if (!current.session || current.version !== event.expectedVersion)
          throw new EncounterHttpError(409, "O encontro mudou. Confira o equipamento novamente.");
        const actor = Object.hasOwn(current.state.participants, event.participantId)
          ? current.state.participants[event.participantId] : undefined;
        const ownerId = actor && getEncounterParticipantUserId(actor);
        if (!actor?.characterId || !ownerId || actor.npcCampaignId)
          throw new EncounterHttpError(409, "Ficha do personagem não está vinculada.");
        const source = await readEligibleGmTabletopSheet(db, transaction, user.uid, ownerId, actor.characterId);
        const sheet = mapFirestoreToCharacter(source.id, source.data() ?? {});
        let index = 0;
        let resolved;
        try {
          resolved = attemptEquipmentRepair(current.state, current.session, sheet, event, () => {
            const slot = index++;
            return noteDie(repairDice[slot] ??= Math.floor(Math.random() * 20) + 1);
          });
        } catch (cause) {
          throw new EncounterHttpError(409, cause instanceof Error ? cause.message : "Reparo indisponível.");
        }
        if (index === 1)
          attackPresentation = projectPrivateAdjudicationDice([repairDice[0]], [event.participantId]);
        const data = { state: resolved.encounter, session: resolved.session, version: current.version + 1, updatedAt: new Date() };
        const document = { ...current, ...data };
        await captureEncounterArchiveOutcome(db, transaction, current, document, user.uid, event.type);
        writeEncounter(data);
        return { document, cloudAreaResolutions: [], equipmentRepairAttempt: resolved.summary };
      }

      if (event.type === "treatment-revive") {
        if (!canReferee)
          throw new EncounterHttpError(403, "Somente o mestre pode adjudicar Reviver.");
        if (!current.session || current.version !== event.expectedVersion)
          throw new EncounterHttpError(409, "A versão ou sessão do encontro mudou.");
        try {
          const actor = Object.hasOwn(current.state.participants, event.participantId)
            ? current.state.participants[event.participantId] : undefined;
          if (!actor?.characterId) throw new Error("Ficha do personagem não está vinculada.");
          const ownerId = getEncounterParticipantUserId(actor);
          if (!ownerId) throw new Error("Ficha do personagem não está vinculada.");
          const snapshot = await transaction.get(
            db.collection("users").doc(ownerId).collection("characters").doc(actor.characterId),
          );
          if (!snapshot.exists) throw new Error("Ficha do personagem não encontrada.");
          const sheet = mapFirestoreToCharacter(snapshot.id, snapshot.data() ?? {});
          const animationFaces: number[] = [];
          const resolved = executeTreatmentRevive(current.state, current.session, event, sheet, () => {
            const face = treatmentReviveDie ??= Math.floor(Math.random() * 20) + 1;
            if (current.tabletop && animationFaces.length < 2) animationFaces.push(face);
            return noteDie(face);
          });
          if (animationFaces.length === 1)
            attackPresentation = projectPrivateAdjudicationDice(animationFaces, [event.participantId, event.targetId]);
          const data = {state: resolved.encounter, session: resolved.session, version: current.version + 1, updatedAt: new Date()};
          const document = { ...current, ...data };
          await captureEncounterArchiveOutcome(db, transaction, current, document, user.uid, event.type);
          writeEncounter(data);
          return { document, cloudAreaResolutions: [] };
        } catch (cause) {
          throw new EncounterHttpError(409, cause instanceof Error ? cause.message : "Reviver indisponível.");
        }
      }

      if (event.type === "disarm-unarmed" || event.type === "disarm-weapon" || event.type === "counter-disarm") {
        const delegatedDisarm = gmActiveSheetParticipantId === event.participantId ||
          gmReactionSheetParticipantId === event.participantId;
        try {
          assertEncounterEventAuthorized({
            tabletop: current.tabletop, actorId: user.uid, isAdministrator: canReferee,
            adminId: current.adminId, participantUserIds: current.participantUserIds,
            state: current.state, event, gmActiveSheetParticipantId, gmReactionSheetParticipantId,
          });
        } catch (cause) {
          throw new EncounterHttpError(403, cause instanceof Error ? cause.message : "Desarme não autorizado.");
        }
        if (!current.session || current.version !== event.expectedVersion) {
          throw new EncounterHttpError(
            409,
            "A versão ou a sessão do encontro mudou.",
          );
        }
        try {
          const { actor, holder } = getUnarmedDisarmTarget(
            current.state,
            event,
          );
          const [actorSheet, holderSheet] = await Promise.all(
            [actor, holder].map(async (participant) => {
              const ownerId = getEncounterParticipantUserId(participant);
              if (!ownerId || !participant.characterId)
                throw new Error("Ficha vinculada inválida.");
              const sheet = delegatedDisarm
                ? await readOptionalGmTabletopSheet(db, transaction, user.uid, ownerId, participant.characterId)
                : await transaction.get(db.collection("users").doc(ownerId).collection("characters").doc(participant.characterId));
              if (!sheet?.exists) {
                if (delegatedDisarm) throw new EncounterHttpError(403, TABLETOP_GM_SHEET_UNAVAILABLE);
                throw new Error("Ficha vinculada não encontrada.");
              }
              return mapFirestoreToCharacter(sheet.id, sheet.data() ?? {});
            }),
          );
          let index = 0;
          const resolved = executeUnarmedDisarm(
            current.state,
            current.session,
            event,
            actorSheet,
            holderSheet,
            () => {
              const slot = index++;
              return noteDie(disarmDice[slot] ??= Math.floor(Math.random() * 20) + 1);
            },
            false,
            (face) => recordOwnCheck(face, event.participantId),
          );
          const data = {
            state: resolved.encounter,
            session: resolved.session,
            version: current.version + 1,
            updatedAt: new Date(),
          };
          const document = { ...current, ...data };
          await captureEncounterArchiveOutcome(
            db,
            transaction,
            current,
            document,
            user.uid,
            event.type,
          );
          writeEncounter(data);
          return { document, cloudAreaResolutions: [] };
        } catch (cause) {
          if (cause instanceof EncounterHttpError) throw cause;
          throw new EncounterHttpError(
            409,
            cause instanceof Error ? cause.message : "Desarme indisponível.",
          );
        }
      }

      if ((isEncounterConstructCommand(event) || event.type === "repair-construct") &&
          event.expectedVersion !== current.version)
        throw new EncounterHttpError(409, "A Mesa mudou. Confira o Construct antes de repetir a ação.");

      if (isEncounterConstructCommand(event)) {
        try {
          const state = executeEncounterConstructCommand({
            state: current.state,
            session: current.session,
            gmUserId: current.adminId,
            actorUserId: user.uid,
            isAdministrator: canReferee,
            participantUserIds: current.participantUserIds,
            event,
          });
          const updated = {
            state,
            version: current.version + 1,
            updatedAt: new Date(),
          };
          const document = { ...current, ...updated };
          await captureEncounterArchiveOutcome(
            db,
            transaction,
            current,
            document,
            user.uid,
            event.type,
          );
          writeEncounter(updated);
          return {
            document,
            cloudAreaResolutions: [],
          };
        } catch (cause) {
          if (cause instanceof ConstructCommandError)
            throw new EncounterHttpError(cause.status, cause.message);
          throw cause;
        }
      }

      try {
        const actorId =
          current.tabletop ||
          canReferee ||
          event.type === "recover-hero-point" ||
          event.type === "seize-initiative" ||
          event.type === "stand-up" ||
          event.type === "draw-session-weapon" ||
          event.type === "switch-alternate-equipment" ||
          event.type === "move-by-action" ||
          event.type === "terrain-movement" ||
          event.type === "trip-maneuver" ||
          event.type === "aid-maneuver" ||
          event.type === "scene-object-attack" ||
          event.type === "weapon-defense-reaction" ||
          event.type === "redirect-attack" ||
          event.type === "takedown-attack" ||
          event.type === "manage-protection" ||
          event.type === "manage-movement-effect" ||
          event.type === "manage-personal-size" ||
          event.type === "manage-scene-environment" ||
          event.type === "manage-scene-variable" ||
          event.type === "manage-scene-summon" ||
          event.type === "manage-enhanced-trait" ||
          event.type === "manage-personal-form" ||
          event.type === "prepare-deflect" ||
          event.type === "bestow-hero-point" ||
          event.type === "use-extra-effort-action" ||
          event.type === "drop-prone" ||
          event.type === "feint" ||
          event.type === "grab-maneuver" ||
          event.type === "ready-maneuver" ||
          event.type === "begin-defend" ||
          event.type === "begin-aim" ||
          event.type === "maintain-aim" ||
          event.type === "delay-turn" ||
          event.type === "extra-effort-affliction-resistance" ||
          event.type === "set-extra-effort-fatigue-recovery"
            ? user.uid
            : (getActiveEncounterParticipantIdForUser(
                current.state,
                user.uid,
              ) ?? user.uid);
        assertEncounterEventAuthorized({
          tabletop: current.tabletop,
          actorId,
          isAdministrator: canReferee,
          adminId: current.adminId,
          participantUserIds: current.participantUserIds,
          state: current.state,
          event,
          gmActiveSheetParticipantId, gmReactionSheetParticipantId,
        });
      } catch (cause) {
        throw new EncounterHttpError(
          403,
          cause instanceof Error ? cause.message : "Evento não autorizado",
        );
      }

      if (event.type === "aid-maneuver" || event.type === "trip-maneuver" || event.type === "scene-object-attack" || event.type === "weapon-defense-reaction" || event.type === "redirect-attack" || event.type === "takedown-attack") {
        if (!current.session || current.version !== event.expectedVersion)
          throw new EncounterHttpError(409, "O encontro mudou. Recarregue antes da manobra.");
        let resolved: { encounter: EncounterState; session: typeof current.session };
        let frozenAttacker: Awaited<ReturnType<typeof readGmTabletopParticipantSheet>> = null;
        const delegatedManeuverId = (event.type === "aid-maneuver" || event.type === "trip-maneuver" ||
          event.type === "scene-object-attack") && gmActiveSheetParticipantId === event.participantId
          ? event.participantId : undefined;
        const delegatedManeuver = delegatedManeuverId
          ? await readGmTabletopParticipantSheet(db, transaction, current, user.uid, delegatedManeuverId) : null;
        if (delegatedManeuverId && !delegatedManeuver)
          throw new EncounterHttpError(403, TABLETOP_GM_SHEET_UNAVAILABLE);
        const delegatedActor = gmReaction ?? delegatedManeuver;
        try {
          if (gmReaction && event.type === "redirect-attack") {
            const originalAttackerId = current.state.redirectAttackWindow?.attackerId;
            frozenAttacker = await readGmTabletopParticipantSheet(db, transaction, current, user.uid, originalAttackerId);
            if (!frozenAttacker) throw new EncounterHttpError(403, TABLETOP_GM_SHEET_UNAVAILABLE);
          }
          const window = event.type === "weapon-defense-reaction"
            ? getDefendedWeaponWindow(current.state, event.defenderId, event.expectedVersion)
            : undefined;
          if (event.type === "weapon-defense-reaction" && !window)
            throw new Error("A defesa recente não pertence a esta reação.");
          const ids = event.type === "weapon-defense-reaction"
            ? [event.defenderId, window!.attackerId]
            : event.type === "redirect-attack"
              ? [event.tricksterId, event.targetId]
              : event.type === "takedown-attack"
                ? [event.actorId, event.targetId]
                : [event.participantId, event.targetId];
          const loadLinked = async (participantId: string) => {
            const participant = Object.hasOwn(current.state.participants, participantId)
              ? current.state.participants[participantId] : undefined;
            const ownerId = participant && getEncounterParticipantUserId(participant);
            if (!ownerId || !participant.characterId) return undefined;
            const sheet = delegatedActor
              ? await readOptionalGmTabletopSheet(db, transaction, user.uid, ownerId, participant.characterId)
              : await transaction.get(db.collection("users").doc(ownerId).collection("characters").doc(participant.characterId));
            if (!sheet?.exists) return undefined;
            return mapFirestoreToCharacter(sheet.id, sheet.data() ?? {});
          };
          const [actor, target, eligibleIds] = await Promise.all([
            loadLinked(ids[0]),
            loadLinked(ids[1]),
            event.type === "scene-object-attack" || event.type === "redirect-attack" || event.type === "takedown-attack"
              ? resolveConfiguredInterposerIds(current.state, ids[1], loadLinked)
              : [],
          ]);
          if (delegatedManeuver && event.type === "aid-maneuver" && !(await loadLinked(event.allyId)))
            throw new EncounterHttpError(403, TABLETOP_GM_SHEET_UNAVAILABLE);
          if (!actor || !target) {
            if (delegatedActor) throw new EncounterHttpError(403, TABLETOP_GM_SHEET_UNAVAILABLE);
            throw new Error("Ficha vinculada inválida ou indisponível.");
          }
          const interpose = { id: String(current.version + 1), eligibleIds };
          let dieIndex = 0;
          const roll = () => {
            const index = dieIndex++;
            const face = tripDice[index] ??= Math.floor(Math.random() * 20) + 1;
            // Aid itself is a single supporting check, not an opposed sequence.
            return event.type === "aid-maneuver" ? observeOwnCheck(face, event.participantId) : noteDie(face);
          };
          resolved = event.type === "aid-maneuver"
            ? executeEncounterAid(current.state, current.session, event, actor, roll)
            : event.type === "trip-maneuver"
            ? executeTripManeuver(current.state, current.session, event, actor, target, roll,
              { automaticDefense: current.tabletop && (!canReferee || !!delegatedManeuver),
                observeOwnAttackFace: (face) => recordOwnCheck(face, event.participantId) })
            : event.type === "scene-object-attack"
              ? executeSceneObjectAttack(current.state, current.session, event, actor, target, roll, interpose)
              : event.type === "weapon-defense-reaction"
                ? executeDefenseWeaponReaction(current.state, current.session, event, actor, target, roll,
                  (face) => recordOwnCheck(face, event.defenderId))
                : event.type === "redirect-attack"
                ? executeRedirectAttack(current.state, current.session, event, actor, target, roll, interpose)
                : executeTakedown(current.state, current.session, event, actor, target, roll, interpose,
                  (face) => recordOwnCheck(face, event.actorId));
        } catch (cause) {
          if (cause instanceof EncounterHttpError) throw cause;
          throw new EncounterHttpError(409, cause instanceof Error ? cause.message : "A manobra não está disponível.");
        }
        if (current.tabletop && event.type === "scene-object-attack" && "engine" in resolved)
          attackPresentation = projectOwnAttackDice(resolved.engine, event.participantId);
        const settled = await settleHostedImmortality(db, transaction, current, resolved.encounter, resolved.session,
          undefined, delegatedActor ? user.uid : undefined);
        const patch = {
          state: settled.encounter,
          session: settled.session,
          version: current.version + 1,
          updatedAt: new Date(),
        };
        const document = { ...current, ...patch };
        await captureEncounterArchiveOutcome(db, transaction, current, document, user.uid, event.type);
        if (delegatedActor && settled.encounter.interposeWindow && !current.state.interposeWindow) {
          const window = settled.encounter.interposeWindow;
          transaction.set(reference.collection("actionAuthority").doc("interpose"), {
            windowId: window.id, gmId: user.uid, participantId: delegatedActor.participantId,
            ownerId: delegatedActor.ownerId, characterId: delegatedActor.sheet.id, attackActorId: window.hit.actorId,
            ...(frozenAttacker ? { attackActorOwnerId: frozenAttacker.ownerId, attackActorSheetId: frozenAttacker.sheet.id } : {}),
          });
        }
        writeEncounter(patch);
        return { document, cloudAreaResolutions: [] };
      }

      if (event.type === "draw-session-weapon" || event.type === "switch-alternate-equipment" || event.type === "move-by-action" || event.type === "terrain-movement" || event.type === "basic-move-object" || isSustainedObjectAction(event)) {
        const isDrawing = event.type === "draw-session-weapon";
        if (!current.session || current.version !== event.expectedVersion)
          throw new EncounterHttpError(409, isDrawing
            ? "O encontro mudou. Recarregue antes de sacar a arma."
            : event.type === "switch-alternate-equipment"
              ? "O encontro mudou. Recarregue antes de trocar o equipamento."
              : "O encontro mudou. Recarregue antes de mover.");
        let resolved: { encounter: EncounterState; session?: typeof current.session };
        try {
          const participant = current.state.participants[event.participantId];
          const ownerId = getEncounterParticipantUserId(participant);
          if (!ownerId || !participant.characterId)
            throw new Error("Ficha vinculada inválida.");
          const snapshot = gmActiveSheetParticipantId === event.participantId
            ? await readOptionalGmTabletopSheet(db, transaction, user.uid, ownerId, participant.characterId)
            : await transaction.get(db.collection("users").doc(ownerId).collection("characters").doc(participant.characterId));
          if (!snapshot?.exists) {
            if (gmActiveSheetParticipantId === event.participantId)
              throw new EncounterHttpError(403, TABLETOP_GM_SHEET_UNAVAILABLE);
            throw new Error("Ficha vinculada não encontrada.");
          }
          const character = mapFirestoreToCharacter(snapshot.id, snapshot.data() ?? {});
          resolved = event.type === "draw-session-weapon"
            ? executeDrawSessionWeapon(current.state, current.session, event, character)
            : event.type === "switch-alternate-equipment"
              ? executeSwitchAlternateEquipment(current.state, current.session, event, character)
              : event.type === "terrain-movement"
              ? { encounter: executeTerrainMovement(current.state, current.session, current.version, event, character) }
              : event.type === "basic-move-object"
                ? { encounter: executeBasicMoveObject(current.state, current.session, current.version, event, character) }
                : isSustainedObjectAction(event)
                  ? executeSustainedObjectAction(current.state, current.session, current.version, event, character)
                  : { encounter: executeMoveByAction(current.state, current.session, event, character) };
        } catch (cause) {
          if (cause instanceof EncounterHttpError) throw cause;
          throw new EncounterHttpError(409, cause instanceof Error ? cause.message : isDrawing
            ? "Não foi possível sacar a arma."
            : "Não foi possível mover.");
        }
        if (resolved.encounter === current.state && (resolved.session ?? current.session) === current.session)
          return { document: current, cloudAreaResolutions: [] };
        const patch = {
          state: resolved.encounter,
          ...(resolved.session === undefined ? {} : { session: resolved.session }),
          version: current.version + 1,
          updatedAt: new Date(),
        };
        const document = { ...current, ...patch };
        await captureEncounterArchiveOutcome(db, transaction, current, document, user.uid, event.type);
        writeEncounter(patch);
        return { document, cloudAreaResolutions: [] };
      }

      if (event.type === "set-extra-effort-fatigue-recovery") {
        if (current.status !== "active" || current.version !== event.expectedVersion || !current.session) {
          throw new EncounterHttpError(409, "O encontro mudou. Recarregue e tente novamente.");
        }
        let result;
        try {
          result = applySessionEvent(current.session, event);
        } catch (error) {
          throw new EncounterHttpError(409, error instanceof Error ? error.message : "Escolha indisponível.");
        }
        if (!result.changed) return { document: current, cloudAreaResolutions: [] };
        const patch = { session: result.state, version: current.version + 1, updatedAt: new Date() };
        const updated = { ...current, ...patch };
        await captureEncounterArchiveOutcome(db, transaction, current, updated, user.uid, event.type);
        writeEncounter(patch);
        return { document: updated, cloudAreaResolutions: [] };
      }

      if (
        (event.type === "set-direct-attack-visibility" || event.type === "begin-defend" || event.type === "begin-aim" || event.type === "maintain-aim") &&
        (current.status !== "active" ||
          !current.session ||
          event.expectedVersion !== current.version)
      )
        throw new EncounterHttpError(
          409,
          event.type === "set-direct-attack-visibility" ? "O encontro mudou. Confirme a circunstância novamente." : event.type === "begin-defend" ? "O encontro mudou. Confirme Defender novamente." : "O encontro mudou. Recarregue e tente mirar novamente.",
        );

      if (event.type === "ready-maneuver") {
        if (current.status !== "active" || !current.session || event.expectedVersion !== current.version)
          throw new EncounterHttpError(409, "O encontro mudou. Recarregue antes de preparar.");
        const authorityRef = current.tabletop
          ? reference.collection("actionAuthority").doc(`ready:${event.actorId}`) : undefined;
        const previousAuthority = authorityRef ? (await transaction.get(authorityRef)).data() : undefined;
        const currentReady = current.state.participants[event.actorId]?.readiedAction;
        const fingerprint = currentReady && JSON.stringify([
          currentReady.actionKind, currentReady.action, currentReady.trigger, currentReady.declaredRound,
          currentReady.destination?.x ?? null, currentReady.destination?.y ?? null,
        ]);
        const samePreparation = previousAuthority && fingerprint && previousAuthority.fingerprint === fingerprint;
        const originalGm = samePreparation ? previousAuthority?.requestedBy : undefined;
        const delegatedDeclare = event.operation === "declare" && gmActiveSheetParticipantId === event.actorId
          ? await readGmTabletopParticipantSheet(db, transaction, current, user.uid, event.actorId) : undefined;
        if (event.operation === "declare" && gmActiveSheetParticipantId && !delegatedDeclare)
          throw new EncounterHttpError(403, TABLETOP_GM_SHEET_UNAVAILABLE);
        const previousScope = samePreparation && typeof originalGm === "string" &&
          await allowsTableAccess(db, transaction, snapshot.data(), { uid: originalGm, isAdministrator: true })
          ? await readGmTabletopParticipantSheet(db, transaction, current, originalGm, event.actorId) : null;
        if (event.operation === "confirm-adjudicated" && samePreparation &&
            (!previousScope || previousScope.ownerId !== previousAuthority?.ownerId ||
              previousScope.sheet.id !== previousAuthority?.sheetId)) {
          const state = expireEncounterReady(current.state, event.actorId);
          const data = { state, version: current.version + 1, updatedAt: new Date() };
          writeEncounter(data);
          if (authorityRef) transaction.delete(authorityRef);
          return { document: { ...current, ...data }, cloudAreaResolutions: [] };
        }
        let state: EncounterState;
        try {
          const actor = current.state.participants[event.actorId];
          const character = await (async () => {
            if (!getReadyMovementDestination(current.state, event) || !actor?.characterId)
              return undefined;
            const ownerId = getEncounterParticipantUserId(actor);
            if (!ownerId) throw new Error("Ficha vinculada inválida.");
            const sheet = delegatedDeclare?.sheet ?? previousScope?.sheet ?? await transaction.get(
              db.collection("users").doc(ownerId).collection("characters").doc(actor.characterId),
            );
            if (!sheet.exists) throw new Error("Ficha vinculada não encontrada.");
            return mapFirestoreToCharacter(sheet.id, sheet.data() ?? {});
          })();
          state = executeReadyCommand(current.state, current.session, event, character);
        } catch (cause) {
          throw new EncounterHttpError(409, cause instanceof Error ? cause.message : "Ação preparada indisponível.");
        }
        const data = { state, version: current.version + 1, updatedAt: new Date() };
        const document = { ...current, ...data };
        await captureEncounterArchiveOutcome(db, transaction, current, document, user.uid, event.type);
        const prepared = state.participants[event.actorId]?.readiedAction;
        if (authorityRef && prepared && delegatedDeclare) {
          transaction.set(authorityRef, {
            requestedBy: user.uid, ownerId: delegatedDeclare.ownerId, sheetId: delegatedDeclare.sheet.id,
            fingerprint: JSON.stringify([prepared.actionKind, prepared.action, prepared.trigger,
              prepared.declaredRound, prepared.destination?.x ?? null, prepared.destination?.y ?? null]),
          });
        } else if (authorityRef && previousAuthority) transaction.delete(authorityRef);
        writeEncounter(data);
        return { document, cloudAreaResolutions: [] };
      }

      if (event.type === "feint" || event.type === "grab-maneuver") {
        if (
          current.status !== "active" ||
          !current.session ||
          event.expectedVersion !== current.version
        )
          throw new EncounterHttpError(
            409,
            "O encontro mudou. Recarregue antes de repetir a manobra.",
          );
        const session = current.session;
        try {
          const targetId =
            event.type === "feint"
              ? event.targetId
              : getGrabCommandTargetId(current.state, event);
          const loadManeuverSheet = async (id: string | undefined) => {
            if (id === undefined) return undefined;
            const participant = Object.hasOwn(current.state.participants, id)
              ? current.state.participants[id] : undefined;
            const ownerId = participant && getEncounterParticipantUserId(participant);
            if (!ownerId || !participant?.characterId || participant.kind === "object") {
              if (gmActiveSheetParticipantId) throw new EncounterHttpError(403, TABLETOP_GM_SHEET_UNAVAILABLE);
              throw new Error("Ficha vinculada inválida.");
            }
            const sheet = gmActiveSheetParticipantId
              ? await readOptionalGmTabletopSheet(db, transaction, user.uid, ownerId, participant.characterId)
              : await transaction.get(db.collection("users").doc(ownerId).collection("characters").doc(participant.characterId));
            if (!sheet?.exists) {
              if (gmActiveSheetParticipantId) throw new EncounterHttpError(403, TABLETOP_GM_SHEET_UNAVAILABLE);
              throw new Error("Ficha vinculada não encontrada.");
            }
            return mapFirestoreToCharacter(sheet.id, sheet.data() ?? {});
          };
          const [actor, target] = await Promise.all([loadManeuverSheet(event.actorId), loadManeuverSheet(targetId)]);
          if (gmActiveSheetParticipantId && event.type === "feint" && event.setUpAllyIds)
            await Promise.all(event.setUpAllyIds.map(loadManeuverSheet));
          let diceIndex = 0;
          if (!actor) throw new Error("Ficha do autor não encontrada.");
          const roll = () => {
            const slot = diceIndex++;
            return noteDie(combatManeuverDice[slot] ??= Math.floor(Math.random() * 20) + 1);
          };
          const resolvedCommand = (() => {
            if (event.type === "grab-maneuver") {
              return resolveGrabCommandState(
                current.state, session, event, actor, target, roll,
                (face) => recordOwnCheck(face, event.actorId),
              );
            }
            if (!target) throw new Error("Ficha do alvo não encontrada.");
            const resolved = executeFeint(
              current.state, session, event, actor, target, roll,
              (face) => recordOwnCheck(face, event.actorId),
            );
            return { state: { ...resolved.encounter, lastFeint: resolved.summary }, session };
          })();
          const data = {
            ...resolvedCommand,
            version: current.version + 1,
            updatedAt: new Date(),
          };
          const document = { ...current, ...data };
          await captureEncounterArchiveOutcome(
            db,
            transaction,
            current,
            document,
            user.uid,
            event.type,
          );
          writeEncounter(data);
          return { document, cloudAreaResolutions: [] };
        } catch (cause) {
          if (cause instanceof EncounterHttpError) throw cause;
          throw new EncounterHttpError(
            409,
            cause instanceof Error ? cause.message : "Manobra indisponível.",
          );
        }
      }

      if (event.type === "extra-effort-affliction-resistance") {
        if (
          current.version !== event.expectedVersion ||
          current.session === undefined
        ) {
          throw new EncounterHttpError(
            409,
            "O encontro mudou ou não tem estado de combate. Recarregue e tente novamente.",
          );
        }
        const participant = current.state.participants[event.participantId];
        if (!participant?.characterId) {
          throw new EncounterHttpError(
            409,
            "O participante não tem uma ficha vinculada.",
          );
        }
        const sheet = await transaction.get(
          db
            .collection("users")
            .doc(user.uid)
            .collection("characters")
            .doc(participant.characterId),
        );
        if (!sheet.exists) {
          throw new EncounterHttpError(
            409,
            "A ficha vinculada não foi encontrada.",
          );
        }
        let result;
        try {
          result = executeExtraEffortAfflictionResistance(
            current.state,
            current.session,
            event,
            mapFirestoreToCharacter(sheet.id, sheet.data() ?? {}),
            () => {
              const face = extraEffortResistanceRoll ??= Math.floor(Math.random() * 20) + 1;
              return getEncounterParticipantUserId(participant) === user.uid
                ? observeOwnCheck(face, event.participantId) : noteDie(face);
            },
          );
        } catch (error) {
          throw new EncounterHttpError(
            409,
            error instanceof Error
              ? error.message
              : "Não foi possível resolver a Resistência.",
          );
        }
        const patch = {
          state: result.encounter,
          session: result.session,
          version: current.version + 1,
          updatedAt: new Date(),
        };
        const updated = { ...current, ...patch };
        await captureEncounterArchiveOutcome(
          db,
          transaction,
          current,
          updated,
          user.uid,
          event.type,
        );
        writeEncounter(patch);
        return { document: updated, cloudAreaResolutions: [] };
      }

      if (event.type === "teleport") {
        if (event.expectedVersion !== current.version) {
          throw new EncounterHttpError(
            409,
            "O encontro mudou; confira o destino novamente.",
          );
        }
        const actor = current.state.participants[event.participantId];
        const ownerId = actor ? getEncounterParticipantUserId(actor) : null;
        if (
          !ownerId ||
          !actor?.characterId ||
          event.participantId !== current.state.activeParticipantId
        )
          throw new EncounterHttpError(
            409,
            "Teleporte exige uma ficha vinculada em seu turno.",
          );
        const characterSnapshot = await transaction.get(
          db
            .collection("users")
            .doc(ownerId)
            .collection("characters")
            .doc(actor.characterId),
        );
        if (!characterSnapshot.exists)
          throw new EncounterHttpError(
            409,
            "A ficha vinculada não está disponível.",
          );
        let teleported;
        try {
          teleported = resolveCharacterTeleport(
            current.state,
            current.session,
            event,
            mapFirestoreToCharacter(
              characterSnapshot.id,
              characterSnapshot.data() ?? {},
            ),
          );
        } catch (cause) {
          throw new EncounterHttpError(
            409,
            cause instanceof Error
              ? cause.message
              : "Não foi possível executar Teleporte.",
          );
        }
        const changes = {
          state: teleported.encounter,
          ...(teleported.session === current.session ? {} : { session: teleported.session }),
          version: current.version + 1,
          updatedAt: new Date(),
        };
        const document = { ...current, ...changes };
        await captureEncounterArchiveOutcome(
          db,
          transaction,
          current,
          document,
          user.uid,
          event.type,
        );
        writeEncounter(changes);
        return { document, cloudAreaResolutions: [] };
      }

      if (event.type === "leap") {
        if (event.expectedVersion !== current.version) {
          throw new EncounterHttpError(
            409,
            "O encontro mudou; confira o trajeto novamente.",
          );
        }
        const actor = current.state.participants[event.participantId];
        const ownerId = actor ? getEncounterParticipantUserId(actor) : null;
        if (
          !ownerId ||
          !actor?.characterId ||
          event.participantId !== current.state.activeParticipantId
        )
          throw new EncounterHttpError(
            409,
            "Salto exige uma ficha vinculada em seu turno.",
          );
        const characterSnapshot = await transaction.get(
          db
            .collection("users")
            .doc(ownerId)
            .collection("characters")
            .doc(actor.characterId),
        );
        if (!characterSnapshot.exists)
          throw new EncounterHttpError(
            409,
            "A ficha vinculada não está disponível.",
          );
        let state;
        try {
          state = executeCharacterLeap(
            current.state,
            current.session,
            event,
            mapFirestoreToCharacter(
              characterSnapshot.id,
              characterSnapshot.data() ?? {},
            ),
          );
        } catch (cause) {
          throw new EncounterHttpError(
            409,
            cause instanceof Error
              ? cause.message
              : "Não foi possível executar Salto.",
          );
        }
        const changes = {
          state,
          version: current.version + 1,
          updatedAt: new Date(),
        };
        const document = { ...current, ...changes };
        await captureEncounterArchiveOutcome(
          db,
          transaction,
          current,
          document,
          user.uid,
          event.type,
        );
        writeEncounter(changes);
        return { document, cloudAreaResolutions: [] };
      }

      if ((event.type === "move-vehicle" || event.type === "vehicle-maneuver" ||
          event.type === "resolve-vehicle-pursuit" || event.type === "board-vehicle" || event.type === "leave-vehicle") &&
          event.expectedVersion !== undefined && current.version !== event.expectedVersion)
        throw new EncounterHttpError(409, "A mesa mudou. Selecione a ficha novamente.");
      if (event.type === "resolve-vehicle-pursuit" && gmActiveSheetParticipantId === event.pursuerParticipantId &&
          current.state.participants[event.pursuerParticipantId]?.remoteCampaignVehicle)
        throw new EncounterHttpError(403, TABLETOP_GM_SHEET_UNAVAILABLE);
      const scopedVehicleTargetId = event.type === "resolve-vehicle-pursuit" &&
          gmActiveSheetParticipantId === event.pursuerParticipantId ? event.pursuedParticipantId
        : event.type === "board-vehicle" && gmActiveSheetParticipantId === event.passengerId ? event.vehicleParticipantId
        : undefined;
      if (scopedVehicleTargetId) {
        const target = Object.hasOwn(current.state.participants, scopedVehicleTargetId)
          ? current.state.participants[scopedVehicleTargetId] : undefined;
        if (target?.characterId && !target.npcCampaignId &&
            !(await readGmTabletopParticipantSheet(db, transaction, current, user.uid, target.id)))
          throw new EncounterHttpError(403, TABLETOP_GM_SHEET_UNAVAILABLE);
      }

      if (event.type === "move-vehicle" || event.type === "vehicle-maneuver") {
        const participant = current.state.participants[event.participantId];
        if (participant?.remoteCampaignVehicle) {
          try {
            await assertLiveCampaignRemoteVehicle({
              db,
              transaction,
              encounterId,
              participant,
              actorId: user.uid,
              encounterAdminId: current.adminId,
              now: new Date(),
            });
          } catch (cause) {
            throw new EncounterHttpError(
              403,
              cause instanceof Error
                ? cause.message
                : "O controle remoto não está disponível.",
            );
          }
        }
      }

      if (event.type === "manage-scene-summon") {
        if (!current.session || current.version !== event.expectedVersion || !canReferee)
          throw new EncounterHttpError(409, "O encontro mudou. Confira Invocar novamente.");
        const actor = Object.hasOwn(current.state.participants, event.participantId) ? current.state.participants[event.participantId] : undefined;
        const ownerId = actor && getEncounterParticipantUserId(actor);
        if (!actor?.characterId || !ownerId || (ownerId !== current.adminId && !current.participantUserIds.includes(ownerId)))
          throw new EncounterHttpError(409, "Ficha do invocador indisponível.");
        const actorDoc = await transaction.get(db.collection("users").doc(ownerId).collection("characters").doc(actor.characterId));
        if (!actorDoc.exists) throw new EncounterHttpError(409, "Ficha do invocador indisponível.");
        const caster = mapFirestoreToCharacter(actorDoc.id, actorDoc.data() ?? {});
        const prep = await transaction.get(db.collection("gmEncounterPrep").doc(encounterId));
        const campaignId = prep.data()?.campaignId;
        if (typeof campaignId !== "string" || !campaignId || campaignId.includes("/") || campaignId === "." || campaignId === "..")
          throw new EncounterHttpError(409, "Vincule o encontro à campanha antes de Invocar.");
        const campaignDoc = await transaction.get(db.collection("campaigns").doc(campaignId));
        if (!campaignDoc.exists) throw new EncounterHttpError(409, "Campanha indisponível.");
        const campaign = campaignFromDocument(campaignDoc.id, campaignDoc.data() ?? {});
        if (!campaign.members.some((member) => member.userId === user.uid && member.role === "administrator") ||
            !canBindPrepToEncounter(campaign, current.state))
          throw new EncounterHttpError(403, "Somente o mestre da campanha vinculada pode usar Invocar.");
        let output;
        try {
          if (event.operation === "activate") {
            const selected = caster.powers.filter((power) => power.id === event.powerId);
            const profile = selected.length === 1 ? readSceneControlProfile(selected[0]) : undefined;
            if (profile?.kind !== "summon" || profile.templateId === "." || profile.templateId === "..")
              throw new Error("A fonte não tem modelo de capanga escolhido.");
            const key = createHash("sha256").update(JSON.stringify([user.uid, profile.templateId])).digest("hex");
            const [templateDoc, sheetDoc] = await Promise.all([
              transaction.get(db.collection("gmCampaignPrep").doc(campaignId).collection("npcTemplates").doc(key)),
              transaction.get(db.collection("users").doc(user.uid).collection("characters").doc(profile.templateId)),
            ]);
            if (!templateDoc.exists || !sheetDoc.exists) throw new Error("Salve o modelo de capanga na preparação da campanha.");
            const applied = startSceneSummon({
              state: current.state, session: current.session, currentVersion: current.version, expectedVersion: event.expectedVersion,
              casterId: event.participantId, powerId: event.powerId, gmId: user.uid, caster, campaign,
              template: templateDoc.data() as NpcTemplate, templateSheet: mapFirestoreToCharacter(sheetDoc.id, sheetDoc.data() ?? {}),
              roll: () => noteDie(summonInitiative ??= randomInt(1, 21)),
            });
            output = { encounter: applied.state, session: applied.session };
          } else output = applyPresentOrRetiredSummonCommand(current.state, current.session, current.version, event, caster);
        } catch (cause) {
          throw new EncounterHttpError(409, cause instanceof Error ? cause.message : "Invocar está indisponível.");
        }
        if (output.encounter === current.state && output.session === current.session)
          return { document: current, cloudAreaResolutions: [] };
        const patch = { state: output.encounter, session: output.session, version: current.version + 1, updatedAt: new Date() };
        const updated = { ...current, ...patch };
        await captureEncounterArchiveOutcome(db, transaction, current, updated, user.uid, event.type);
        writeEncounter(patch);
        return { document: updated, cloudAreaResolutions: [] };
      }

      if (event.type === "approve-second-chance-focus") {
        if (!canReferee) throw new EncounterHttpError(403, "Somente o mestre pode aprovar Segunda Chance.");
        if (current.status !== "active" || current.version !== event.expectedVersion)
          throw new EncounterHttpError(409, "O encontro mudou. Confira a aprovação novamente.");
        const row = Object.hasOwn(current.state.participants, event.participantId)
          ? current.state.participants[event.participantId] : undefined;
        const ownerId = row ? getEncounterParticipantUserId(row) : undefined;
        if (!ownerId || !row?.characterId || row.kind === "object" ||
            (ownerId !== current.adminId && !current.participantUserIds.includes(ownerId)))
          throw new EncounterHttpError(409, "Ficha vinculada não disponível.");
        const sheet = await transaction.get(db.collection("users").doc(ownerId).collection("characters").doc(row.characterId));
        if (!sheet.exists) throw new EncounterHttpError(409, "Ficha vinculada não disponível.");
        let state;
        try {
          state = setEncounterSecondChanceApproval(current.state, event.participantId,
            mapFirestoreToCharacter(sheet.id, sheet.data() ?? {}), event.focus, event.approved);
        } catch (cause) {
          throw new EncounterHttpError(400, cause instanceof Error ? cause.message : "Aprovação indisponível.");
        }
        if (state === current.state) return { document: current, cloudAreaResolutions: [] };
        const patch = { state, version: current.version + 1, updatedAt: new Date() };
        const updated = { ...current, ...patch };
        await captureEncounterArchiveOutcome(db, transaction, current, updated, user.uid, event.type);
        writeEncounter(patch);
        return { document: updated, cloudAreaResolutions: [] };
      }

      if (event.type === "manage-scene-variable" || event.type === "manage-scene-environment" || event.type === "manage-personal-size" || event.type === "manage-enhanced-trait" || event.type === "manage-personal-form" || event.type === "prepare-deflect" || event.type === "bestow-hero-point") {
        if (!current.session || current.version !== event.expectedVersion)
          throw new EncounterHttpError(409, "O encontro mudou. Confira o poder novamente.");
        const actor = current.state.participants[event.participantId];
        const ownerId = actor ? getEncounterParticipantUserId(actor) : undefined;
        if (!ownerId || !actor?.characterId || (gmActiveSheetParticipantId !== event.participantId &&
            ownerId !== current.adminId && !current.participantUserIds.includes(ownerId)))
          throw new EncounterHttpError(409, "Ficha vinculada não disponível.");
        const snapshot = await transaction.get(db.collection("users").doc(ownerId).collection("characters").doc(actor.characterId));
        if (!snapshot.exists) throw new EncounterHttpError(409, "Ficha vinculada não disponível.");
        let result;
        try {
          const sheet = mapFirestoreToCharacter(snapshot.id, snapshot.data() ?? {});
          result = event.type === "manage-scene-variable"
            ? executeSceneVariable(current.state, current.session, current.version, event, sheet)
            : event.type === "manage-scene-environment"
            ? { encounter: executeSceneEnvironment(current.state, current.session, current.version, event, sheet), session: current.session }
            : event.type === "manage-personal-size"
            ? executePersonalSize(current.state, current.session, current.version, event, sheet)
            : event.type === "manage-enhanced-trait"
              ? executeEnhancedTrait(current.state, current.session, current.version, event, sheet)
              : event.type === "manage-personal-form"
                ? executePersonalForm(current.state, current.session, current.version, event, sheet)
                : event.type === "prepare-deflect"
                  ? executeDeflect(current.state, current.session, current.version, event, sheet)
                  : executeLuckBestow(current.state, current.session, current.version, event, sheet);
        } catch (cause) {
          throw new EncounterHttpError(409, cause instanceof Error ? cause.message : "Não foi possível executar o poder.");
        }
        if (result.session === current.session && result.encounter === current.state)
          return { document: current, cloudAreaResolutions: [] };
        const patch = { state: result.encounter, session: result.session, version: current.version + 1, updatedAt: new Date() };
        const updated = { ...current, ...patch };
        await captureEncounterArchiveOutcome(db, transaction, current, updated, user.uid, event.type);
        writeEncounter(patch);
        return { document: updated, cloudAreaResolutions: [] };
      }

      if (event.type === "manage-movement-effect") {
        if (!current.session) throw new EncounterHttpError(409, "O encontro não tem sessão persistida.");
        let result;
        try {
          result = manageMovementEffect(current.state, current.session, current.version, event);
        } catch (cause) {
          throw new EncounterHttpError(409, cause instanceof Error ? cause.message : "Ação de movimento inválida.");
        }
        if (result.session === current.session && result.state === current.state)
          return { document: current, cloudAreaResolutions: [] };
        const patch = { ...result, version: current.version + 1, updatedAt: new Date() };
        const updated = { ...current, ...patch };
        await captureEncounterArchiveOutcome(db, transaction, current, updated, user.uid, event.type);
        writeEncounter(patch);
        return { document: updated, cloudAreaResolutions: [] };
      }

      if (event.type === "manage-protection") {
        if (event.expectedVersion !== undefined && event.expectedVersion !== current.version)
          throw new EncounterHttpError(409, "O encontro mudou. Confira a Proteção novamente.");
        if (!current.session)
          throw new EncounterHttpError(
            409,
            "O encontro não tem sessão persistida.",
          );
        let session;
        try {
          session = executeProtectionCommand(
            current.session,
            current.state,
            event,
          );
        } catch (cause) {
          throw new EncounterHttpError(
            409,
            cause instanceof Error
              ? cause.message
              : "Ação de Proteção inválida.",
          );
        }
        if (session === current.session)
          return { document: current, cloudAreaResolutions: [] };
        const updated = {
          ...current,
          session,
          version: current.version + 1,
          updatedAt: new Date(),
        };
        await captureEncounterArchiveOutcome(
          db,
          transaction,
          current,
          updated,
          user.uid,
          event.type,
        );
        writeEncounter({
          session,
          version: updated.version,
          updatedAt: updated.updatedAt,
        });
        return { document: updated, cloudAreaResolutions: [] };
      }

      if (event.type === "resolve-vehicle-collision") {
        try {
          let index = 0;
          const updated = resolveEncounterVehicleCollision(
            current,
            event,
            () => {
              const value =
                collisionRolls[index] ?? Math.floor(Math.random() * 20) + 1;
              collisionRolls[index++] = value;
              return noteDie(value);
            },
          );
          if (updated !== current) {
            if (current.tabletop && canReferee)
              attackPresentation = projectPrivateAdjudicationDice(collisionRolls.slice(0, index), [event.vehicleId, event.targetId]);
            const capture = await prepareEncounterArchiveCapture(
              db,
              transaction,
              current,
              user.uid,
              "events",
            );
            capture(updated);
            writeEncounter({
              session: updated.session,
              vehicleCollisionLedger: updated.vehicleCollisionLedger,
              version: updated.version,
              updatedAt: updated.updatedAt,
            });
          }
          return { document: updated, cloudAreaResolutions: [] };
        } catch (cause) {
          throw new EncounterHttpError(
            409,
            cause instanceof Error
              ? cause.message
              : "Não foi possível resolver a colisão.",
          );
        }
      }

      if (event.type === "use-extra-effort-action") {
        if (event.expectedVersion !== undefined && current.version !== event.expectedVersion)
          throw new EncounterHttpError(409, "A mesa mudou. Selecione a ficha novamente.");
        let resolved: ReturnType<typeof resolveEncounterExtraAction>;
        try {
          resolved = resolveEncounterExtraAction(
            current.state,
            current.session,
            event.participantId,
            event.round,
          );
        } catch (cause) {
          throw new EncounterHttpError(
            409,
            cause instanceof Error ? cause.message : "Ação extra indisponível.",
          );
        }
        const fields = {
          state: resolved.encounter,
          session: resolved.session,
          version: current.version + 1,
          updatedAt: new Date(),
        };
        const document = { ...current, ...fields };
        await captureEncounterArchiveOutcome(
          db,
          transaction,
          current,
          document,
          user.uid,
          event.type,
        );
        writeEncounter(fields);
        return {
          document,
          cloudAreaResolutions: [],
        };
      }

      const heroPointRecovery =
        event.type === "recover-hero-point"
          ? (() => {
              if (event.expectedVersion !== undefined && current.version !== event.expectedVersion)
                throw new EncounterHttpError(409, "A mesa mudou. Selecione a ficha novamente.");
              if (current.session === undefined) {
                throw new EncounterHttpError(
                  409,
                  "Este encontro não possui estado de combate persistido",
                );
              }
              try {
                return executeHeroPointRecovery(current.session, {
                  participantId: event.participantId,
                  conditionInstanceId: event.conditionInstanceId,
                });
              } catch (cause) {
                throw new EncounterHttpError(
                  409,
                  cause instanceof Error
                    ? cause.message
                    : "Não foi possível recuperar a condição com Hero Point",
                );
              }
            })()
          : null;

      const seizeInitiativeExecution =
        event.type === "seize-initiative"
          ? (() => {
              if (current.session === undefined) {
                throw new EncounterHttpError(
                  409,
                  "Este encontro não possui estado de combate persistido",
                );
              }
              try {
                return executeSeizeInitiative(current.state, current.session, {
                  participantId: event.participantId,
                });
              } catch (cause) {
                throw new EncounterHttpError(
                  409,
                  cause instanceof Error
                    ? cause.message
                    : "Não foi possível usar Tomar a Iniciativa",
                );
              }
            })()
          : null;

      if (event.type === "spend-action" && event.expectedVersion !== undefined &&
          current.version !== event.expectedVersion)
        throw new EncounterHttpError(409, "A mesa mudou. Selecione a ficha novamente.");

      const postureExecution: ExecuteStandUpResult | null =
        event.type === "stand-up" || event.type === "drop-prone"
          ? (() => {
              if (event.expectedVersion !== undefined && current.version !== event.expectedVersion)
                throw new EncounterHttpError(409, "A mesa mudou. Selecione a ficha novamente.");
              if (current.session === undefined) {
                throw new EncounterHttpError(
                  409,
                  "Este encontro não possui estado de combate persistido",
                );
              }
              try {
                if (event.type === "drop-prone") {
                  return executeDropProne(
                    current.state,
                    current.session,
                    event.participantId,
                  );
                }
                return executeStandUp(
                  current.state,
                  current.session,
                  {
                    participantId: event.participantId,
                    method: event.method,
                  },
                  standUpRoll === undefined ? undefined : () => noteDie(standUpRoll),
                );
              } catch (cause) {
                throw new EncounterHttpError(
                  409,
                  cause instanceof Error
                    ? cause.message
                    : "Não foi possível ficar de pé",
                );
              }
            })()
          : null;

      const vehicleDeployment =
        event.type === "deploy-alternate-vehicle"
          ? (() => {
              if (event.expectedVersion !== undefined && event.expectedVersion !== current.version)
                throw new EncounterHttpError(409, "A mesa mudou. Selecione a ficha novamente.");
              if (current.session === undefined) {
                throw new EncounterHttpError(
                  409,
                  "Este encontro não possui estado de combate persistido",
                );
              }
              try {
                return executeAlternateVehicleDeployment(
                  current.state,
                  current.session,
                  event,
                );
              } catch (cause) {
                throw new EncounterHttpError(
                  409,
                  cause instanceof Error
                    ? cause.message
                    : "Não foi possível chamar o veículo alternativo",
                );
              }
            })()
          : null;
      if ((event.type === "adjudicate-session-equipment" || event.type === "adjudicate-equipment-on-hand" ||
        event.type === "expire-scene-equipment") &&
          event.expectedVersion !== undefined && event.expectedVersion !== current.version)
        throw new EncounterHttpError(409, "O encontro mudou. Confira o equipamento novamente.");

      if (event.type === "adjudicate-equipment-on-hand" && current.tabletop) {
        const actor = Object.hasOwn(current.state.participants, event.participantId)
          ? current.state.participants[event.participantId] : undefined;
        if (actor?.characterId && !actor.npcCampaignId)
          await readEligibleGmTabletopSheet(db, transaction, user.uid, getEncounterParticipantUserId(actor), actor.characterId);
      }

      const sessionEvent = isEncounterSessionEvent(event) ? event : null;
      const effectiveSessionEvent =
        event.type === "repair-construct" ||
        event.type === "adjudicate-object-damage" ||
        event.type === "repair-object"
          ? event
          : sessionEvent;
      const encounterEvent: EncounterEvent | null =
        effectiveSessionEvent === null &&
        vehicleDeployment === null &&
        heroPointRecovery === null &&
        seizeInitiativeExecution === null &&
        postureExecution === null
          ? event.type === "vehicle-maneuver"
            ? { ...event, d20: vehicleManeuverRoll }
            : event.type === "resolve-vehicle-pursuit" &&
                vehiclePursuitRolls !== undefined
              ? { ...event, d20Rolls: vehiclePursuitRolls }
              : (event as EncounterEvent)
          : null;
      if (effectiveSessionEvent !== null && current.session === undefined) {
        throw new EncounterHttpError(
          409,
          "Este encontro não possui estado de combate persistido",
        );
      }

      const sourceSession =
        vehicleDeployment !== null
          ? vehicleDeployment.session
          : heroPointRecovery !== null
            ? heroPointRecovery.session
            : seizeInitiativeExecution !== null
              ? seizeInitiativeExecution.session
              : postureExecution !== null
                ? postureExecution.session
                : effectiveSessionEvent !== null
                  ? applySessionEvent(current.session!, effectiveSessionEvent)
                      .state
                  : undefined;

      if ((event.type === "adjudicate-equipment-on-hand" || event.type === "expire-scene-equipment") &&
          sourceSession === current.session) return { document: current, cloudAreaResolutions: [] };

      if (
        (event.type === "advance-turn" || event.type === "delay-turn") &&
        event.expectedVersion !== undefined &&
        event.expectedVersion !== current.version
      ) {
        throw new EncounterHttpError(409, "O encontro mudou. Confirme o turno novamente.");
      }
      if (event.type === "advance-turn" && event.cloudReview !== undefined) {
        if (!canReferee)
          throw new EncounterHttpError(403, "Só o mestre pode confirmar a geometria da Nuvem.");
        if (current.version !== event.cloudReview.expectedVersion || !current.session)
          throw new EncounterHttpError(409, "O encontro mudou; confirme as alturas atuais novamente.");
      }
      if ((event.type === "set-position" || event.type === "set-vehicle-position") &&
          event.expectedVersion !== undefined && event.expectedVersion !== current.version)
        throw new EncounterHttpError(409, "A mesa mudou. Selecione a peça novamente.");
      if (event.type === "set-position-lock" && event.expectedVersion !== current.version)
        throw new EncounterHttpError(409, "A mesa mudou. Reabra o menu da peça.");
      if (event.type === "set-minion-category" && event.expectedVersion !== current.version)
        throw new EncounterHttpError(409, "O encontro mudou antes da classificação.");

      if (event.type === "convert-action" && event.expectedVersion !== current.version)
        throw new EncounterHttpError(409, "O encontro mudou. Confirme a troca de ação novamente.");
      const advanced =
        event.type === "advance-turn" && current.session !== undefined
          ? advanceEncounterTurn(current.state, current.session, {
              rollAfflictionRecovery:
                observeRoll(createEncounterRecoveryRoller(recoveryRollSeed)),
              cloudAreaSchedule: current.state.cloudAreaSchedule,
              cloudReview: event.cloudReview,
              rollCloudArea: observeRoll(createEncounterCloudRoller(recoveryRollSeed)),
              rollSecondaryDamageResistance:
                observeRoll(createEncounterScheduledRoller(recoveryRollSeed, "secondary-damage")),
              rollHomingDamageResistance:
                observeRoll(createEncounterScheduledRoller(recoveryRollSeed, "homing-damage")),
              rollHomingMultiTargetDamageResistance:
                observeRoll(createEncounterScheduledRoller(recoveryRollSeed, "homing-multi-damage")),
            })
          : undefined;
      if (event.type === "start-encounter" && (current.tabletop || event.awareness !== undefined || event.combatantIds !== undefined) && !canReferee)
        throw new EncounterHttpError(403, "Só o mestre pode preparar o combate.");
      const started =
        event.type === "start-encounter"
          ? startEncounterStateWithInitiative(
              current.state,
              observeRoll(createEncounterInitiativeRoller(initiativeRollSeed)),
              event.awareness,
              event.combatantIds,
              current.tabletop ? (roll) => { initiativeDice.push(roll); } : undefined,
            )
          : undefined;
      if (started?.changed === false) return { document: current, cloudAreaResolutions: [] };
      const reducedState =
        vehicleDeployment !== null
          ? vehicleDeployment.encounter
          : seizeInitiativeExecution !== null
            ? seizeInitiativeExecution.encounter
            : postureExecution !== null
              ? postureExecution.encounter
              : heroPointRecovery !== null || effectiveSessionEvent !== null
                ? current.state
                : (advanced?.encounter ??
                  started?.state ??
                  applyEncounterEvent(
                    current.state,
                    encounterEvent!,
                    current.session,
                  ).state);
      assertEncounterAnchorsUnchanged(current.state, reducedState);
      const stateBeforeObjectExpiry =
        event.type === "advance-turn" && advanced === undefined
          ? pruneEncounterConcentration(reducedState, current.state)
          : event.type === "delay-turn" || event.type === "remove-participant"
            ? pruneEncounterConcentration(reducedState)
            : reducedState;
      const delayedSession = event.type === "delay-turn" && current.session !== undefined
        ? settleEncounterAfterDelay(
            stateBeforeObjectExpiry,
            advanceEncounterRoundDurations(current.state, stateBeforeObjectExpiry, current.session).session,
          )
        : undefined;
      const startingSession = event.type === "start-encounter" && started?.changed
        ? prepareOpeningCombatSession(started.state, current.session, event.awareness)
        : undefined;
      const turnSession = advanced?.session ?? delayedSession;
      const resolvedTurnSession =
        current.session !== undefined && turnSession !== undefined
          ? await resolveRoundMoribund({
              previous: current.state,
              next: stateBeforeObjectExpiry,
              previousSession: current.session,
              nextSession: turnSession,
              roll: (participantId) =>
                noteDie((hashText(`${recoveryRollSeed}:moribundo:${participantId}`) % 20) + 1),
              loadCharacter: async (participantId) => {
                const participant = current.state.participants[participantId];
                if (!participant?.characterId) return null;
                const ownerId = getEncounterParticipantUserId(participant);
                if (
                  ownerId !== current.adminId &&
                  !current.participantUserIds.includes(ownerId)
                ) return null;
                const sheet = await transaction.get(
                  db.collection("users").doc(ownerId)
                    .collection("characters").doc(participant.characterId),
                );
                return sheet.exists
                  ? mapFirestoreToCharacter(sheet.id, sheet.data() ?? {})
                  : null;
              },
            })
          : undefined;
      const sessionUpdate =
        startingSession !== undefined
          ? { session: startingSession }
          : sourceSession !== undefined
          ? { session: sourceSession }
          : resolvedTurnSession === undefined
            ? {}
            : { session: resolvedTurnSession };
      const failedStandUpCheck =
        postureExecution?.check?.outcome === "failure"
          ? postureExecution.check
          : undefined;
      if (failedStandUpCheck !== undefined) {
        return {
          document: current,
          cloudAreaResolutions: [],
          standUpCheck: failedStandUpCheck,
        };
      }
      const objectSession = sessionUpdate.session ?? current.session;
      const reconciledObjects = objectSession === undefined
        ? undefined : reconcileSustainedEncounterEffects(stateBeforeObjectExpiry, objectSession);
      const objectState = reconciledObjects?.encounter ?? stateBeforeObjectExpiry;
      const settledTraits = reconciledObjects && await settleHostedEnhancedTraitSession(
        db, transaction, { ...current, state: objectState }, reconciledObjects.session, scopedTraits);
      const settled = settledTraits
        ? await settleHostedImmortality(db, transaction, current, objectState, settledTraits, undefined, scopedGmId)
        : undefined;
      const nextState = settled?.encounter ?? objectState;
      const sessionPatch = settled && settled.session !== storedSession ? { session: settled.session } : {};
      const persistedSession = settled && scopedTraits?.deferred.size
        ? { session: preserveDeferredHostedTraits(nextState, settled.session, scopedTraits) } : sessionPatch;
      const nextDocument: EncounterDocument = {
        ...current,
        state: nextState,
        ...sessionUpdate,
        ...sessionPatch,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      await captureEncounterArchiveOutcome(
        db,
        transaction,
        current,
        nextDocument,
        user.uid,
        event.type,
      );
      writeEncounter({
        state: nextState,
        ...sessionUpdate,
        ...persistedSession,
        version: nextDocument.version,
        updatedAt: nextDocument.updatedAt,
      });
      return {
        document: nextDocument,
        cloudAreaResolutions: advanced?.cloudAreaResolutions ?? [],
        ...(postureExecution?.check === undefined
          ? {}
          : { standUpCheck: postureExecution.check }),
      };
      };
      const committed = await applyCommand();
      const roll = "standUpCheck" in committed ? committed.standUpCheck : undefined;
      if (audit && committed.document.version !== current.version) {
        if (event.type === "vehicle-maneuver") {
          const maneuver = committed.document.state.lastVehicleManeuver;
          if (maneuver && "check" in maneuver && maneuver.check) noteDie(maneuver.check.request.d20);
        }
        if (event.type === "resolve-vehicle-pursuit") {
          const pursuit = committed.document.state.lastVehiclePursuit;
          if (pursuit?.pursuer.kind === "resolved") noteDie(pursuit.pursuer.d20);
          if (pursuit?.pursued.kind === "resolved") noteDie(pursuit.pursued.d20);
          if (pursuit?.tieBreak) noteDie(pursuit.tieBreak.d20);
        }
      }
      audit?.finish(roll?.d20 === undefined ? undefined : { d20: roll.d20, outcome: roll.outcome },
        diceCount > 0 ? { faces, count: diceCount } : undefined);
      const mayPublish = isPublishedDiceEvent(event) &&
        projectPublishedEventDice(event, committed.document, current.version) !== undefined;
      const isDisarmCheck = event.type === "disarm-unarmed" || event.type === "disarm-weapon" ||
        event.type === "counter-disarm" || event.type === "weapon-defense-reaction";
      const presentation = committed.document.version === current.version + 1
        ? attackPresentation ?? (ownCheck && (isDisarmCheck ? projectOwnDisarmDice : projectOwnSingleCheckDice)(ownCheck.faces, ownCheck.subjectId))
        : undefined;
      return { ...committed, mayPublish, initiativeDice, presentation, sharingAtRoll, rollActor: { uid: user.uid, isAdministrator: canReferee } };
    });

    scheduleOwnDice(reference, execution.rollActor, execution.document, execution.presentation);
    if (execution.mayPublish && isPublishedDiceEvent(event)) {
      try {
        after(async () => {
          try { await publishVehicleDice(reference, execution.rollActor, event, execution.document.version, execution.sharingAtRoll); }
          catch (error) { console.warn("[TabletopDice] Optional roll publication failed", error); }
        });
      } catch (error) {
        console.warn("[TabletopDice] Optional roll publication was not scheduled", error);
      }
    }
    if (event.type === "start-encounter" && execution.initiativeDice.length) {
      try {
        after(async () => {
          try { await publishInitiativeDice(reference, execution.rollActor, execution.document.version, execution.initiativeDice, execution.sharingAtRoll); }
          catch (error) { console.warn("[TabletopDice] Optional initiative publication failed", error); }
        });
      } catch (error) {
        console.warn("[TabletopDice] Optional initiative publication was not scheduled", error);
      }
    }
    const standUpCheck =
      "standUpCheck" in execution ? execution.standUpCheck : undefined;
    return NextResponse.json({
      encounter: serializeEncounter(execution.document),
      cloudAreaResolutions: execution.cloudAreaResolutions,
      ...(standUpCheck === undefined ? {} : { standUpCheck }),
      ...("equipmentRepairAttempt" in execution ? { equipmentRepairAttempt: execution.equipmentRepairAttempt } : {}),
    });
  } catch (cause) {
    if (cause instanceof InterposePendingError || cause instanceof TabletopPositionLockError ||
        cause instanceof SessionEquipmentRejected) {
      return NextResponse.json({ message: cause.message }, { status: 409 });
    }
    if (cause instanceof EncounterHttpError || cause instanceof TabletopError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    if (cause instanceof SessionActionRestrictionError || cause instanceof EncounterActionBudgetError) {
      return NextResponse.json({ message: cause.message }, { status: 400 });
    }
    console.error("[EncounterAPI] event failed", cause);
    return NextResponse.json(
      { message: "Não foi possível aplicar o evento" },
      { status: 500 },
    );
  }
}
