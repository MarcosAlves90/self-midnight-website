import { applyDeviceProtectionLoan, parseDeviceProtectionLoanCommand } from "@/modules/asset-uses/domain/device-protection-loan";
import { lendCertifiedDeviceProtection } from "@/modules/asset-uses/application/lend-certified-device-protection";
import { attemptEquipmentRepair } from "@/modules/equipment-repair/application/attempt-equipment-repair";
import { assertEncounterAnchorsUnchanged } from "@/modules/encounter-state/domain/encounter-state";
import { resolveTableAccess } from "@/modules/encounter-state/domain/table-access";
import type { EncounterState } from "@/modules/encounter-state";
import type { SessionState } from "@/modules/session-state";
import { withDirectPowerTargets } from "@/modules/encounter-session-state/application/spatial-target-eligibility";
import { listEncounterSecondChanceOptions } from "@/modules/encounter-state/domain/second-chance-approvals";
import { getImmortalityTimelineChange, parseImmortalityTimelineCommand, settleLocalEncounterImmortality, type ImmortalityTimelineChange } from "@/modules/encounter-session-state/application/settle-encounter-immortality";
import { listSceneControlOptions } from "@/modules/encounter-session-state/application/scene-control-options";
import { executeSceneVariable } from "@/modules/encounter-session-state/application/execute-scene-variable";
import { getImposedActionConditions } from "@/modules/session-state/domain/session-agency";
import { executeSceneAgency } from "@/modules/encounter-session-state/application/execute-scene-agency";
import { executeFinishingAttack } from "@/modules/encounter-session-state/application/execute-finishing-attack";
import { executeSlamAttack } from "@/modules/encounter-session-state/application/execute-slam-attack";
import { executeEncounterRecover } from "@/modules/encounter-session-state/application/execute-encounter-recover";
import { selectEncounterSensoryOptions, type EncounterSensoryOptions } from "@/modules/encounter-session-state/application/execute-sensory-contact";
import { executeSensoryAction as executeSensoryCommand, isSensoryChallenge, isSensoryLedgerCommand } from "@/modules/encounter-session-state/application/execute-sensory-action";
import { reconcilePrivateSensoryEffects } from "@/modules/encounter-session-state/application/sensory-scene-state";
import { setSensoryDefenseWindow } from "@/modules/power-uses/domain/sensory-defense-window";
import { bindSensoryChallenge, readSensoryChallenge, type PrivateSensoryChallengeRecord } from "@/modules/encounter-session-state/application/sensory-private-challenge-record";
import { bindPrivateSensoryEffect, readBoundPrivateSensoryEffect, type PrivateSensoryEffectRecord } from "@/modules/encounter-session-state/application/sensory-private-effect-record";
import { parseSensoryEncounterCommand, type SensoryEncounterCommand } from "@/modules/encounter-session-state/application/sensory-encounter-command";
import { getSensoryReceiptView, type PrivateSensoryReceipt, type SensoryReceiptView } from "@/modules/encounter-session-state/application/sensory-private-receipt";
import { executeSceneEnvironment } from "@/modules/encounter-session-state/application/execute-scene-environment";
import { executeLuckBestow } from "@/modules/encounter-session-state/application/execute-luck-bestow";
import { executeDeflect } from "@/modules/encounter-session-state/application/execute-deflect";
import { canInspectPersonalPowerOptions, listPersonalPowerOptions, type EncounterPersonalPowerOptions } from "@/modules/encounter-session-state/application/personal-power-options";
import { executePersonalForm } from "@/modules/encounter-session-state/application/execute-personal-form";
import { listBasicObjectPowerOptions, type EncounterObjectPowerOptions } from "@/modules/encounter-session-state/application/object-power-profile";
import { executeSustainedObjectAction, isSustainedObjectAction } from "@/modules/encounter-session-state/application/execute-sustained-object-action";
import { reconcileSustainedEncounterEffects, rehydrateEnhancedTraits } from "@/modules/encounter-session-state/application/reconcile-sustained-personal-effects";
import { listEncounterMapParticipantIds } from "@/modules/encounter-state";
import { executeEnhancedTrait } from "@/modules/encounter-session-state/application/execute-enhanced-trait";
import { executePersonalSize } from "@/modules/encounter-session-state/application/execute-personal-size";
import { parseRicochetSelection } from "@/modules/encounter-session-state/application/ricochet-selection";
import { reconcileArrayMaintenance } from "@/modules/encounter-session-state/application/reconcile-array-maintenance";
import { executeContextualAdvantage, getContextualAdvantageRelatedParticipants } from "@/modules/encounter-session-state/application/execute-contextual-advantage";
import { assertTabletopEncounterActorAuthorized, assertTabletopDemoralizeAuthorized, isContextualAdvantageCommand } from "@/modules/encounter-state/application/encounter-event-policy";
import { manageMovementEffect } from "@/modules/encounter-session-state/application/manage-movement-effect";
import { applyFortuneCommand, canExecuteFortuneCommand, canLoadFortuneOptions, parseFortuneCommand, projectFortuneOptions, type FortuneCommand, type FortuneOptions } from "@/modules/hero-point-uses/domain/fortune-command";
import { executeWakeSleeper, rollWakeHearing } from "@/modules/encounter-session-state/application/execute-wake-sleeper";
import { advanceEncounterRoundDurations } from "@/modules/encounter-session-state/domain/advance-encounter-turn";
import { resolveRoundMoribund } from "@/modules/encounter-session-state/application/resolve-round-moribund";
import { prepareOpeningCombatSession } from "@/modules/encounter-session-state/application/apply-opening-surprise";
import { getAttackTradeoffCaps, readAttackTradeoffSubmission } from "@/modules/advantages/domain/attack-tradeoff";
import { settleEncounterAfterDelay } from "@/modules/encounter-session-state/domain/advance-encounter-turn";
import { applyEncounterArrayInput, listEncounterArrayOptions, parseEncounterArrayInput, type EncounterArrayInput, type EncounterArrayOptions } from "@/modules/power-uses/domain/encounter-array-selection";
import { pruneEncounterConcentration } from "@/modules/encounter-session-state/application/prune-encounter-concentration";
import { manageNullifyConcentration } from "@/modules/encounter-session-state/application/manage-nullify-concentration";
import { manageWeakenConcentration } from "@/modules/encounter-session-state/application/manage-weaken-concentration";
import { listChargeMovementModes } from "@/modules/encounter-session-state/application/prepare-ground-charge";
import { executeReadyCommand, getReadyMovementDestination, parseReadyInput } from "@/modules/encounter-session-state/application/execute-ready-command";
import { resolveGrabCommandState } from "@/modules/encounter-session-state/application/execute-grab-from-sheets";
import { setEncounterSecondChanceApproval } from "@/modules/encounter-state/domain/second-chance-approvals";
import { listExtraLimbsGrabOptions } from "@/modules/encounter-session-state/application/extra-limbs-grab";
import { getGrabCommandTargetId, parseGrabInput } from "@/modules/encounter-session-state/application/parse-grab-input";
import { executeFeint } from "@/modules/encounter-session-state/application/execute-feint";
import { projectEncounterPowerOptions } from "@/modules/encounter-session-state/application/project-encounter-power-options";
import { executeTreatmentRevive } from "@/modules/encounter-session-state/application/execute-treatment-revive";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import type { InterposeCommand } from "@/modules/encounter-session-state/application/interpose-damage";
import {
  authorizeInterposeCommand,
  configureInterpose,
  finishInterposeWindow,
  getInterposeResolutionTarget,
  parseInterposeCommand,
} from "@/modules/encounter-session-state/application/interpose-damage";
import {
  resolveConfiguredInterposerIds,
} from "@/modules/encounter-session-state/application/interpose-damage";
import { executeExtraEffortAfflictionResistance } from "@/modules/encounter-session-state/application/execute-extra-effort-affliction-resistance";
import { resolveCharacterTeleport } from "@/modules/encounter-session-state/application/execute-character-teleport";
import { executeCharacterLeap } from "@/modules/encounter-session-state/application/execute-character-leap";
import {
  projectDynamicPowers,
} from "@/modules/power-uses/domain/dynamic-alternate-effects";
import { executeProtectionCommand } from "@/modules/power-uses/domain/maintained-protection";
import { resolveEncounterVehicleCollision } from "@/modules/encounter-session-state/application/resolve-vehicle-collision";
import {
  assertProposalAccess,
  checkProposalReplay,
  ComplicationProposalError,
  getProposalParticipant,
  makeComplicationProposal,
  parseComplicationProposalCommand,
  proposalTarget,
  reviewComplicationProposal,
  type ComplicationProposal,
  type ComplicationProposalCommand,
  type ComplicationProposalInbox,
} from "@/modules/encounter-session-state/application/complication-proposals";
import {
  manageAfflictionConcentration,
} from "@/modules/encounter-session-state/application/manage-affliction-concentration";
import {
  executeDemoralize,
  parseDemoralizeInput,
  type DemoralizeInput,
} from "@/modules/encounter-session-state";
import { executeDrawSessionWeapon } from "@/modules/encounter-session-state/application/execute-draw-session-weapon";
import { executeSwitchAlternateEquipment } from "@/modules/encounter-session-state/application/execute-switch-alternate-equipment";
import { executeEncounterAid } from "@/modules/encounter-session-state/application/execute-encounter-aid";
import { executeTripManeuver } from "@/modules/encounter-session-state/application/execute-trip-maneuver";
import { executeSceneObjectAttack } from "@/modules/encounter-session-state/application/execute-scene-object-attack";
import { executeDefenseWeaponReaction } from "@/modules/encounter-session-state/application/execute-defense-weapon-reaction";
import { executeRedirectAttack } from "@/modules/encounter-session-state/application/execute-redirect-attack";
import { executeTakedown } from "@/modules/encounter-session-state/application/execute-takedown";
import { getDefendedWeaponWindow } from "@/modules/encounter-state/domain/defended-weapon-window";
import { executeBasicMoveObject } from "@/modules/encounter-session-state/application/execute-basic-move-object";
import { executeTerrainMovement } from "@/modules/encounter-session-state/application/execute-terrain-movement";
import { executeMoveByAction } from "@/modules/encounter-session-state/application/execute-move-by-action";
import {
  executeUnarmedDisarm,
  getUnarmedDisarmTarget,
} from "@/modules/encounter-session-state/application/execute-unarmed-disarm";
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
} from "@/modules/encounter-state";
import { hasPowerAttackAdvantage } from "@/modules/advantages";
import {
  applySessionEvent,
  getNaturalDamageRecoveryStep,
  recoverNaturalDamage,
} from "@/modules/session-state";
import { resolveEncounterExtraAction } from "@/modules/encounter-session-state/application/resolve-encounter-extra-action";
import { executeHeroPointRecovery } from "@/modules/hero-point-uses";
import {
  advanceEncounterTurn,
  executeAlternateVehicleDeployment,
  executeEncounterConstructCommand,
  executeSeizeInitiative,
  executeStandUp,
  executeDropProne,
  type ExecuteStandUpResult,
  executeCharacterCure,
  executeCharacterCureEmpathetic,
  executeCharacterCureEnergizing,
  executeCharacterCureAtDistance,
  executeCharacterCureAtPerception,
  executeCharacterCureDiseasePoison,
  executeCharacterCureDiseasePoisonArea,
  executeCharacterCureArea,
  executeCharacterCureStabilizeArea,
  executeCharacterCureAfflictionRecovery,
  executeCharacterCureResurrection,
  executeCharacterCureRestorative,
  executeCharacterCureRestorativePersistent,
  executeCharacterCureStabilize,
  executeCharacterAfflictionAttack,
  executeCharacterAfflictionArea,
  executeCharacterAfflictionSecondary,
  executeCharacterAfflictionMultiattack,
  executeCharacterAfflictionSplit,
  executeCharacterDamageAttack,
  executeInanimateObjectDamageAttack,
  executeCharacterDamageArea,
  executeCharacterDamageCloseConeArea,
  executeCharacterDamageCloseLineArea,
  executeCharacterDamageRangedArea,
  executeCharacterDamageRangedLineArea,
  executeCharacterDamagePerceptionArea,
  executeCharacterDamagePerceptionLineArea,
  executeCharacterDamageMultiattack,
  executeCharacterDamageSecondary,
  executeCharacterDamageSplit,
  createCharacterNullifyBroadAuthorization,
  executeCharacterNullify,
  executeCharacterNullifyArea,
  executeCharacterNullifySimultaneous,
  executeCharacterTeamAfflictionAttack,
  executeCharacterTeamDamageAttack,
  executeCharacterTeamWeakenAttack,
  executeCharacterWeakenAttack,
  executeCharacterWeakenMultiattack,
  executeCharacterWeakenSplit,
  grantEncounterHeroPoint,
  recordEncounterComplication,
  getDamageResistancePenalty,
  listCharacterAfflictionAttackOptions,
  listMountedAfflictionAttackOptions,
  listCharacterAfflictionAreaOptions,
  listCharacterAfflictionSecondaryOptions,
  listCharacterAfflictionMultiattackOptions,
  listCharacterAfflictionSplitOptions,
  listCharacterCureOptions,
  listCharacterCureEmpatheticOptions,
  listCharacterCureEnergizingOptions,
  listCharacterCureAtDistanceOptions,
  listCharacterCureAtPerceptionOptions,
  listCharacterCureDiseasePoisonOptions,
  listCharacterCureDiseasePoisonAreaOptions,
  listCharacterCureAreaOptions,
  listCharacterCureStabilizeAreaOptions,
  listCharacterCureAfflictionRecoveryOptions,
  listCharacterCureResurrectionOptions,
  listCharacterCureRestorativeOptions,
  listCharacterCureRestorativePersistentOptions,
  listCharacterCureStabilizeOptions,
  listCharacterDamageAttackOptions,
  executeVehicleDamageAttack,
  listVehicleDamageTargets,
  listCharacterDamageAreaOptions,
  listCharacterDamageCloseConeAreaOptions,
  listCharacterDamageCloseLineAreaOptions,
  listCharacterDamageRangedAreaOptions,
  listCharacterDamageRangedLineAreaOptions,
  listCharacterDamagePerceptionAreaOptions,
  listCharacterDamagePerceptionLineAreaOptions,
  listCharacterDamageMultiattackOptions,
  listCharacterDamageSecondaryOptions,
  listCharacterDamageSplitOptions,
  listCharacterNullifyOptions,
  listCharacterNullifyAreaOptions,
  listCharacterNullifySimultaneousOptions,
  listCharacterTeamAfflictionOptions,
  listCharacterTeamDamageOptions,
  listCharacterTeamWeakenOptions,
  listCharacterWeakenAttackOptions,
  listCharacterWeakenMultiattackOptions,
  listCharacterWeakenSplitOptions,
  type EncounterCureRestorativeTargetInput,
} from "@/modules/encounter-session-state";
import { buildFolderVisibility } from "@/lib/folder-visibility";
import type { CharacterDocument, Folder } from "@/lib/types/character";
import {
  canUseCampaignNpcSheet,
  getCampaignNpcOptions,
} from "@/modules/campaigns/domain/campaign-npcs";
import { LocalCampaignRepository } from "./local-campaign-repo";
import { LocalCharacterRepository } from "./local-character-repo";
import {
  canManageEncounter,
  createEncounterDocument,
  duplicateEncounterDocument,
  getEncounterCharacterLabel,
  getEncounterVehicleOptions,
  resolveEncounterParticipantDrafts,
  type CreateEncounterInput,
  type DuplicateEncounterInput,
  type EncounterCureExecution,
  type EncounterCureOptions,
  type EncounterAfflictionAttackExecution,
  type EncounterAfflictionAttackOptions,
  type EncounterTeamAfflictionAttackExecution,
  type EncounterTeamAfflictionAttackOptions,
  type EncounterCharacterOption,
  type EncounterDamageAttackOptions,
  type EncounterDamageObjectTargetOption,
  type EncounterDamageExecution,
  type EncounterDocument,
  type EncounterNaturalDamageRecoveryExecution,
  type EncounterNaturalDamageRecoveryOptions,
  type EncounterNaturalDamageRecoverySummary,
  type EncounterComplicationExecution,
  type EncounterComplicationOptions,
  type EncounterComplicationTargetOption,
  type EncounterHeroPointGrantExecution,
  type EncounterNullifyAttackExecution,
  type EncounterNullifyAttackOptions,
  type EncounterNullifyAreaExecution,
  type EncounterNullifyAreaOptions,
  type EncounterNullifySimultaneousExecution,
  type EncounterNullifySimultaneousOptions,
  type EncounterRepository,
  type EncounterUnsubscribe,
  type ExecuteEncounterAfflictionAttackInput,
  type ExecuteEncounterAfflictionInput,
  type ExecuteEncounterCureInput,
  type ExecuteEncounterTeamAfflictionInput,
  type ExecuteEncounterDamageInput,
  type ExecuteEncounterNaturalDamageRecoveryInput,
  type ExecuteEncounterComplicationInput,
  type ExecuteEncounterHeroPointGrantInput,
  type ExecuteEncounterNullifyInput,
  type ExecuteEncounterNullifyAreaInput,
  type ExecuteEncounterNullifySimultaneousInput,
  type EncounterTeamDamageAttackExecution,
  type EncounterTeamDamageAttackOptions,
  type ExecuteEncounterTeamDamageInput,
  type EncounterTeamWeakenAttackExecution,
  type EncounterTeamWeakenAttackOptions,
  type ExecuteEncounterTeamWeakenInput,
  type EncounterWeakenAttackExecution,
  type EncounterWeakenAttackOptions,
  type ExecuteEncounterWeakenInput,
  type EncounterStandUpExecution,
} from "./encounter-repo";


const STORAGE_KEY = "midnight-local-encounters";
const localProposals = new Map<string, readonly ComplicationProposal[]>();
// Browser-only mode has no authenticated private database. Keep plaintext out
// of localStorage and shared encounter objects; the bounded inbox is in-memory.
const localSensoryReceipts: PrivateSensoryReceipt[] = [];
const localSensoryEffects = new Map<string, PrivateSensoryEffectRecord>();
const localSensoryChallenges = new Map<string, PrivateSensoryChallengeRecord>();

interface EncounterListener {
  userId: string;
  isAdministrator: boolean;
  callback: (encounters: EncounterDocument[]) => void;
}

// Keep an async linked-sheet read and its dice/commit in one local operation.
const activeConcentrationMutations = new Set<string>();
const encountersById = new Map<string, EncounterDocument>();
const listeners = new Set<EncounterListener>();
let storageLoaded = false;
let storageListenerAttached = false;

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

function clone<T>(value: T): T {
  if (typeof structuredClone === "function") return structuredClone(value);
  return JSON.parse(JSON.stringify(value)) as T;
}

function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `encounter-${crypto.randomUUID()}`;
  }
  return `encounter-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function readStorage(): EncounterDocument[] {
  if (!canUseStorage()) return [];

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Array<
      EncounterDocument & {
        createdAt: string;
        updatedAt: string;
        complicationProposals?: ComplicationProposal[];
      }
    >;
    return parsed.map(({ complicationProposals, ...document }) => {
      if (Array.isArray(complicationProposals)) localProposals.set(document.id, complicationProposals);
      return {
        ...document,
        status: document.status === "ended" ? "ended" : "active",
        session: stripTransientSensoryDefense(document.session),
        createdAt: new Date(document.createdAt),
        updatedAt: new Date(document.updatedAt),
      };
    });
  } catch {
    return [];
  }
}

function stripTransientSensoryDefense(session: EncounterDocument["session"]) {
  if (!session) return;
  let next = session;
  for (const [id, participant] of Object.entries(session.participants)) {
    if (participant.activeSensoryDefense) next = setSensoryDefenseWindow(next, id);
  }
  return next;
}

function serializeLocalEncounters(): string {
  return JSON.stringify([...encountersById.values()].map((document) => ({
    ...document,
    session: stripTransientSensoryDefense(document.session),
    complicationProposals: localProposals.get(document.id),
  })));
}

function persist(): void {
  if (!canUseStorage()) return;
  try {
    localStorage.setItem(STORAGE_KEY, serializeLocalEncounters());
  } catch {
    // A memória continua sendo a fonte local quando o storage está indisponível.
  }
}

function availableLocalTable(document: EncounterDocument, uid: string, isAdministrator: boolean): boolean {
  if (!document.tabletop || !document.hiddenFromOtherAdmins)
    return canManageEncounter(document, uid, isAdministrator) || document.participantUserIds.includes(uid);
  return resolveTableAccess(document, { uid, isAdministrator, isEligible: true }) !== "unavailable";
}

function emit(): void {
  const documents = [...encountersById.values()].sort(
    (left, right) => right.updatedAt.getTime() - left.updatedAt.getTime(),
  );

  for (const listener of listeners) {
    listener.callback(
      documents
        .filter(
          (document) =>
            document.status === "active" &&
            availableLocalTable(document, listener.userId, listener.isAdministrator),
        )
        .map(clone),
    );
  }
}

function rehydrateLocalTraitSources(state: EncounterState, session: SessionState) {
  return rehydrateEnhancedTraits(state, session, (id) => {
    const actor = state.participants[id];
    return actor?.characterId
      ? new LocalCharacterRepository(getEncounterParticipantUserId(actor)).readCharacterSnapshot(actor.characterId)
      : null;
  });
}

function ensureStorageLoaded(): void {
  if (!storageLoaded) {
    storageLoaded = true;
    for (const document of readStorage()) {
      const session = document.session && rehydrateLocalTraitSources(document.state, document.session);
      encountersById.set(document.id, session === document.session ? document : { ...document, session });
    }
  }

  if (canUseStorage() && !storageListenerAttached) {
    storageListenerAttached = true;
    window.addEventListener("storage", (event) => {
      if (event.key !== STORAGE_KEY) return;
      storageLoaded = false;
      encountersById.clear();
      localProposals.clear();
  localSensoryReceipts.length = 0;
  localSensoryEffects.clear();
  localSensoryChallenges.clear();
      ensureStorageLoaded();
      emit();
    });
  }
}

// All repository instances in this local session share the same held-hit lock.
const resolvingLocalInterposes = new Set<string>();

export class LocalEncounterRepository implements EncounterRepository {
  constructor(
    public readonly userId: string,
    public readonly isAdministrator: boolean,
  ) {
    if (!userId.trim()) throw new Error("usuário do encontro é obrigatório");
    ensureStorageLoaded();
  }

  private readEncounter(encounterId: string): EncounterDocument | undefined {
    const document = encountersById.get(encounterId);
    if (document?.tabletop &&
      (document.hiddenFromOtherAdmins || process.env.NEXT_PUBLIC_MIDNIGHT_PRIVATE_TABLES_ENABLED === "true") &&
      !availableLocalTable(document, this.userId, this.isAdministrator)) return undefined;
    return document;
  }

  async createEncounter(
    input: CreateEncounterInput,
  ): Promise<EncounterDocument> {
    if (input.tabletop !== true) {
      throw new Error("Crie uma mesa pelo fluxo de Mesas; encontros legados não podem ser criados.");
    }
    return this.createEncounterRecord(input);
  }

  protected async createEncounterRecord(input: CreateEncounterInput): Promise<EncounterDocument> {
    if (!this.isAdministrator) {
      throw new Error("somente um administrador pode criar um encontro");
    }
    const characterRepositories = new Map<string, LocalCharacterRepository>();
    const folderCache = new Map<string, Promise<Folder[]>>();
    const repositoryFor = (userId: string) => {
      const existing = characterRepositories.get(userId);
      if (existing) return existing;
      const repository = new LocalCharacterRepository(userId);
      characterRepositories.set(userId, repository);
      return repository;
    };
    const foldersFor = (userId: string) => {
      const existing = folderCache.get(userId);
      if (existing) return existing;
      const pending = repositoryFor(userId).listFolders();
      folderCache.set(userId, pending);
      return pending;
    };
    const campaignRepository = new LocalCampaignRepository(this.userId);
    const participants = await resolveEncounterParticipantDrafts(
      input.participants,
      async (userId, characterId) => {
        const character = await repositoryFor(userId).getCharacter(characterId);
        if (!character || character.userId !== userId) return null;
        const folders = await foldersFor(userId);
        return this.canUseCharacter(userId, character, folders)
          ? character
          : null;
      },
      undefined,
      (campaignId, vehicleAssetId, operator) =>
        campaignRepository.resolveEncounterVehicle(
          campaignId,
          vehicleAssetId,
          operator,
        ),
      async (campaignId, ownerId, characterId) => {
        const campaign = (await campaignRepository.listCampaigns()).find(
          (entry) => entry.id === campaignId,
        );
        if (
          !campaign ||
          !canUseCampaignNpcSheet(campaign, this.userId, ownerId, characterId)
        ) {
          throw new Error(
            "A ficha do NPC deve pertencer ao GM e estar vinculada à campanha que ele administra.",
          );
        }
      },
    );

    const document = createEncounterDocument(
      { title: input.title, participants, tabletop: input.tabletop, prepareInitiative: input.prepareInitiative,
        hiddenFromOtherAdmins: process.env.NEXT_PUBLIC_MIDNIGHT_PRIVATE_TABLES_ENABLED === "true" ? input.hiddenFromOtherAdmins : undefined },
      createId(),
      this.userId,
    );
    encountersById.set(document.id, document);
    persist();
    emit();
    return clone(document);
  }

  async updateTabletop(encounterId: string, command: import("./encounter-repo").TabletopCommand): Promise<EncounterDocument> {
    const { applyTabletopSceneAssetCommand } = await import("./tabletop-scene-assets");
    const { isTabletopSceneAssetCommand } = await import("@/modules/encounter-state/domain/tabletop-scene-assets");
    const { addTabletopCharacter, addTabletopObject, assertTabletopCommand, changeTableVisibility, endTabletopCombat, joinTabletopCombat, leaveTabletopCombat, parseTabletopCommand, placeExistingTabletopPiece, removeTabletop, removeTabletopPiece } = await import("./tabletop-roster");
    command = parseTabletopCommand(command);
    const document = this.readEncounter(encounterId);
    if (!document) throw new Error("Mesa não encontrada.");
    assertTabletopCommand(document, this.userId, command, this.isAdministrator);
    if (command.type === "set-visibility") {
      if (process.env.NEXT_PUBLIC_MIDNIGHT_PRIVATE_TABLES_ENABLED !== "true")
        throw new Error("Configurações de privacidade indisponíveis.");
      const updated = changeTableVisibility(document, command);
      encountersById.set(encounterId, updated);
      persist();
      emit();
      return clone(updated);
    }
    if (isTabletopSceneAssetCommand(command)) {
      const updated = applyTabletopSceneAssetCommand(document, command, createId());
      encountersById.set(encounterId, updated);
      persist();
      emit();
      return clone(updated);
    }
    if (command.type === "remove-table" || command.type === "place-existing-piece" || command.type === "remove-piece") {
      const updated = command.type === "remove-table" ? removeTabletop(document, command) :
        command.type === "remove-piece" ? removeTabletopPiece(document, command) : placeExistingTabletopPiece(document, command);
      encountersById.set(encounterId, updated);
      persist();
      emit();
      return clone(updated);
    }
    if (command.type === "join-combat" || command.type === "leave-combat" || command.type === "end-combat") {
      const updated = command.type === "end-combat" ? endTabletopCombat(document, command) :
        command.type === "leave-combat" ? leaveTabletopCombat(document, command) :
          joinTabletopCombat(document, command, () => Math.floor(Math.random() * 20) + 1);
      encountersById.set(encounterId, updated);
      persist();
      emit();
      return clone(updated);
    }
    if (command.type === "add-object") {
      const updated = addTabletopObject(document, command, "scene-object:" + createId());
      encountersById.set(encounterId, updated);
      persist();
      emit();
      return clone(updated);
    }
    if (command.type !== "add-character") throw new Error("Convites estão disponíveis quando você estiver conectado ao MidNight.");
    const [participant] = await resolveEncounterParticipantDrafts([
      { userId: this.userId, characterId: command.characterId, ...(command.vehicleAssetId === undefined ? {} : { vehicleAssetId: command.vehicleAssetId }) },
    ], async (uid, id) => new LocalCharacterRepository(uid).getCharacter(id));
    const latest = this.readEncounter(encounterId);
    if (!latest) throw new Error("Mesa não encontrada.");
    assertTabletopCommand(latest, this.userId, command, this.isAdministrator);
    const updated = addTabletopCharacter(latest, participant, command.position);
    encountersById.set(encounterId, updated);
    persist();
    emit();
    return clone(updated);
  }

  async listTabletopGuests(): Promise<import("./encounter-repo").TabletopGuest[]> {
    return [];
  }

  async listTabletopSheetOffers(): Promise<import("./encounter-repo").TabletopSheetOffer[]> {
    return [];
  }

  async duplicateEncounter(
    encounterId: string,
    input: DuplicateEncounterInput,
  ): Promise<EncounterDocument> {
    const source = this.readEncounter(encounterId);
    if (source?.tabletop !== true) throw new Error("Mesa não encontrada.");
    if (!canManageEncounter(source, this.userId, this.isAdministrator)) {
      throw new Error("somente o administrador do mapa pode duplicá-lo");
    }

    if (source.status !== "active") throw new Error("Esta mesa não está disponível para clonar.");
    const duplicate = duplicateEncounterDocument(source, createId(), input);
    encountersById.set(duplicate.id, duplicate);
    persist();
    emit();
    return clone(duplicate);
  }

  private canUseCharacter(
    ownerId: string,
    character: CharacterDocument,
    folders: readonly Folder[],
  ): boolean {
    if (ownerId === this.userId) return true;
    if (character.adminHidden) return false;
    return !buildFolderVisibility([...folders]).isHidden(character.folderId);
  }

  private getCombatActor(document: EncounterDocument) {
    if (document.status !== "active") {
      throw new Error("o encontro não está ativo");
    }
    if (document.session === undefined) {
      throw new Error("o encontro ainda não possui estado de combate");
    }
    const actorId = getActiveEncounterParticipantIdForUser(
      document.state,
      this.userId,
    );
    if (!actorId) {
      throw new Error(
        "somente o participante ativo pode executar ações de combate",
      );
    }
    const participant = document.state.participants[actorId];
    if (!participant?.characterId) {
      throw new Error("o participante ativo não possui uma ficha vinculada");
    }
    return { actorId, participant, session: document.session };
  }

  private assertNaturalDamageRecoveryAdministrator(
    document: EncounterDocument,
  ): void {
    if (!this.isAdministrator) {
      throw new Error(
        "somente o administrador pode executar recuperação natural de Dano",
      );
    }
    if (!canManageEncounter(document, this.userId, this.isAdministrator)) {
      throw new Error(
        "somente o administrador do encontro pode executar recuperação natural de Dano",
      );
    }
  }

  private assertComplicationAdministrator(document: EncounterDocument): void {
    if (!this.isAdministrator) {
      throw new Error(
        "somente o administrador pode registrar uma complicação do encontro",
      );
    }
    if (!canManageEncounter(document, this.userId, this.isAdministrator)) {
      throw new Error(
        "somente o administrador do encontro pode registrar uma complicação",
      );
    }
  }

  private async getComplicationTargets(
    document: EncounterDocument,
  ): Promise<EncounterComplicationTargetOption[]> {
    const session = document.session;
    if (!session) return [];
    const participantIds =
      document.state.initiativeOrder.length > 0
        ? document.state.initiativeOrder
        : Object.keys(document.state.participants);
    const targets: Array<EncounterComplicationTargetOption | null> =
      await Promise.all(
        participantIds.map(async (participantId) => {
          const participant = document.state.participants[participantId];
          const sessionParticipant = session.participants[participantId];
          if (
            !participant?.characterId ||
            participant.kind === "object" ||
            sessionParticipant?.kind === "object"
          ) {
            return null;
          }
          const character = await this.loadEncounterCharacter(
            document,
            participantId,
          );
          const complications = (character.identity.complications ?? [])
            .filter(
              (complication) =>
                complication.id.trim() !== "" &&
                complication.name.trim() !== "" &&
                complication.description.trim() !== "",
            )
            .map((complication) => ({
              id: complication.id.trim(),
              name: complication.name.trim(),
              description: complication.description.trim(),
            }));
          if (complications.length === 0) return null;
          return {
            participantId,
            label: participant.label,
            complications,
          } satisfies EncounterComplicationTargetOption;
        }),
      );
    return targets.filter(
      (target): target is EncounterComplicationTargetOption => target !== null,
    );
  }

  private getNaturalDamageRecoveryTargets(
    document: EncounterDocument,
  ): EncounterNaturalDamageRecoveryOptions["targets"] {
    const session = document.session;
    if (!session) return [];

    const participantIds =
      document.state.initiativeOrder.length > 0
        ? document.state.initiativeOrder
        : Object.keys(document.state.participants);

    return participantIds.flatMap((participantId) => {
      const participant = document.state.participants[participantId];
      const sessionParticipant = session.participants[participantId];
      if (
        !participant?.characterId ||
        sessionParticipant === undefined ||
        sessionParticipant.kind === "object" ||
        sessionParticipant.noStamina === true
      ) {
        return [];
      }
      return [
        {
          participantId,
          label: participant.label,
          step: getNaturalDamageRecoveryStep(session, participantId),
          damage: sessionParticipant.damage,
          damageResistancePenalty:
            getDamageResistancePenalty(sessionParticipant),
          conditions: sessionParticipant.conditions.map(
            (condition) => condition.label,
          ),
        },
      ];
    });
  }

  private async loadEncounterCharacter(
    document: EncounterDocument,
    participantId: string,
  ): Promise<CharacterDocument> {
    const participant = document.state.participants[participantId];
    if (!participant?.characterId) {
      throw new Error("o alvo não possui uma ficha vinculada");
    }
    const ownerId = getEncounterParticipantUserId(participant);
    const character = await new LocalCharacterRepository(ownerId).getCharacter(
      participant.characterId,
    );
    if (
      !character ||
      character.id !== participant.characterId ||
      character.userId !== ownerId
    ) {
      throw new Error("a ficha vinculada ao encontro não pôde ser carregada");
    }
    return character;
  }

  private listCombatTargets(
    current: EncounterDocument,
    actorId: string,
  ): Array<{ participantId: string; label: string }> {
    return current.state.initiativeOrder
      .filter((participantId) => participantId !== actorId)
      .map((participantId) => current.state.participants[participantId])
      .filter(
        (participant): participant is NonNullable<typeof participant> =>
          participant !== undefined &&
          participant.characterId !== undefined &&
          current.session?.participants[participant.id] !== undefined,
      )
      .map((participant) => ({
        participantId: participant.id,
        label: participant.label,
      }));
  }

  private listObjectDamageTargets(
    current: EncounterDocument,
  ): EncounterDamageObjectTargetOption[] {
    return listEncounterMapParticipantIds(current.state).flatMap<EncounterDamageObjectTargetOption>(
      (participantId): EncounterDamageObjectTargetOption[] => {
        const participant = current.state.participants[participantId];
        const sessionParticipant = current.session?.participants[participantId];
        if (
          participant?.kind !== "object" ||
          sessionParticipant?.kind !== "object"
        ) {
          return [];
        }
        const holderId = participant.heldByParticipantId;
        if (holderId === undefined) {
          return [
            {
              participantId,
              label: participant.label,
              objectAttackModes: [
                "finishing-routine",
                "finishing-normal",
              ] as const,
            },
          ];
        }
        const holder = current.state.participants[holderId];
        if (
          holder === undefined ||
          holder.kind === "object" ||
          holder.characterId === undefined ||
          current.session?.participants[holderId] === undefined
        ) {
          return [];
        }
        return [
          {
            participantId,
            label: participant.label,
            objectAttackModes: ["smash"] as const,
            heldByParticipantId: holderId,
            ...(participant.objectAttachment === undefined
              ? {}
              : { objectAttachment: participant.objectAttachment }),
            holderLabel: holder.label,
          },
        ];
      },
    );
  }

  private listAfflictionAreaTargets(
    current: EncounterDocument,
  ): Array<{ participantId: string; label: string }> {
    return current.state.initiativeOrder
      .map((participantId) => current.state.participants[participantId])
      .filter(
        (participant): participant is NonNullable<typeof participant> =>
          participant !== undefined &&
          participant.characterId !== undefined &&
          current.session?.participants[participant.id] !== undefined &&
          current.session?.participants[participant.id]?.kind !== "object",
      )
      .map((participant) => ({
        participantId: participant.id,
        label: participant.label,
      }));
  }

  private listCureTargets(
    current: EncounterDocument,
  ): Array<{ participantId: string; label: string }> {
    return current.state.initiativeOrder
      .map((participantId) => current.state.participants[participantId])
      .filter(
        (participant): participant is NonNullable<typeof participant> =>
          participant !== undefined &&
          participant.characterId !== undefined &&
          current.session?.participants[participant.id] !== undefined,
      )
      .map((participant) => ({
        participantId: participant.id,
        label: participant.label,
      }));
  }

  private listCureStabilizeTargets(
    current: EncounterDocument,
  ): Array<{ participantId: string; label: string }> {
    return this.listCureTargets(current).filter(
      (target) =>
        current.session?.participants[target.participantId]?.kind !==
          "object" &&
        current.session?.participants[target.participantId]?.conditions.some(
          (condition) => condition.conditionId === "moribundo",
        ),
    );
  }

  private listCureStabilizeAreaTargets(
    current: EncounterDocument,
  ): Array<{ participantId: string; label: string }> {
    return this.listCureStabilizeTargets(current);
  }

  private listCureRestorativeTargets(
    current: EncounterDocument,
  ): EncounterCureRestorativeTargetInput[] {
    return current.state.initiativeOrder.flatMap((participantId) => {
      const participant = current.state.participants[participantId];
      const sessionParticipant = current.session?.participants[participantId];
      if (
        !participant?.characterId ||
        !current.participantUserIds.includes(
          getEncounterParticipantUserId(participant),
        ) ||
        !sessionParticipant ||
        sessionParticipant.kind === "object"
      ) {
        return [];
      }
      return [
        {
          participantId,
          label: participant.label,
          weakenedTraits: sessionParticipant.weakenedTraits ?? [],
        },
      ];
    });
  }

  private commitEncounterMutation(
    encounterId: string,
    updated: EncounterDocument,
    change?: ImmortalityTimelineChange,
    consumedInterposeWindowId?: string,
  ): void {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    assertEncounterAnchorsUnchanged(current.state, updated.state);
    const completedHeldHit = consumedInterposeWindowId !== undefined &&
      consumedInterposeWindowId === current.state.interposeWindow?.id &&
      updated.state.interposeWindow === undefined;
    if (!completedHeldHit) assertEncounterMutationAllowed(current.state);
    if (updated.version !== current.version + 1) {
      throw new Error("O encontro mudou. Recarregue antes de tentar novamente.");
    }
    // Persist both halves of an expired Create together. The freshly built
    // document is also the one returned by callers, so subscribers and the
    // command result observe the same token set.
    if (updated.session) {
      const reconciled = reconcileSustainedEncounterEffects(updated.state, updated.session);
      updated.state = reconciled.encounter;
      updated.session = reconciled.session;
    }
    if (current.session && updated.session) {
      const settled = settleLocalEncounterImmortality({
        before: current.state, after: updated.state,
        previousSession: current.session, session: updated.session, change,
        loadSheet: (id) => {
          const participant = Object.hasOwn(updated.state.participants, id)
            ? updated.state.participants[id] : undefined;
          if (!participant?.characterId || participant.kind === "object") return null;
          const owner = getEncounterParticipantUserId(participant);
          if (owner !== current.adminId && !current.participantUserIds.includes(owner)) return null;
          return new LocalCharacterRepository(owner).readCharacterSnapshot(participant.characterId);
        },
      });
      if (this.readEncounter(encounterId) !== current)
        throw new Error("O encontro mudou. Recarregue antes de tentar novamente.");
      updated.state = settled.encounter;
      updated.session = settled.session;
    }
    encountersById.set(encounterId, updated);
  }

  async applyInterposeCommand(
    encounterId: string,
    input: InterposeCommand,
  ): Promise<EncounterDocument> {
    const command = parseInterposeCommand(input);
    if (resolvingLocalInterposes.has(encounterId))
      throw new Error("A Interposição deste encontro já está sendo resolvida.");
    resolvingLocalInterposes.add(encounterId);
    try {
      return await this.commitInterposeCommand(encounterId, command);
    } finally {
      resolvingLocalInterposes.delete(encounterId);
    }
  }

  private async commitInterposeCommand(
    encounterId: string,
    command: InterposeCommand,
  ): Promise<EncounterDocument> {
    const current = this.readEncounter(encounterId);
    if (!current || current.status !== "active" || !current.session)
      throw new Error("Encontro indisponível.");
    authorizeInterposeCommand(
      current.state,
      command,
      this.userId,
      canManageEncounter(current, this.userId, this.isAdministrator),
    );
    if (current.version !== command.version)
      throw new Error("O encontro mudou. Recarregue para responder.");
    let state,
      session = current.session;
    if (command.command === "configure") {
      state = configureInterpose(current.state, command);
    } else {
      const { targetId } = getInterposeResolutionTarget(
        current.state,
        session,
        command,
      );
      const sheet = await this.loadEncounterCharacter(current, targetId);
      if (this.readEncounter(encounterId) !== current)
        throw new Error("O encontro mudou. Recarregue para responder.");
      const outcome = finishInterposeWindow(
        current.state,
        session,
        command,
        sheet,
      );
      state = outcome.encounter;
      session = outcome.session;
    }
    const updated = {
      ...current,
      state,
      session,
      version: current.version + 1,
      updatedAt: new Date(),
    };
    this.commitEncounterMutation(encounterId, updated, undefined,
      command.command === "configure" ? undefined : command.windowId);
    persist();
    emit();
    return clone(updated);
  }

  async listDynamicArrayOptions(
    encounterId: string,
  ): Promise<EncounterArrayOptions> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("Encontro não encontrado.");
    const { actorId, session } = this.getCombatActor(current);
    const character = await this.loadEncounterCharacter(current, actorId);
    return listEncounterArrayOptions(current.state, session, actorId, character, current.version);
  }

  async allocateDynamicArray(
    encounterId: string,
    raw: EncounterArrayInput,
  ): Promise<EncounterDocument> {
    const input = parseEncounterArrayInput(raw);
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("Encontro não encontrado.");
    const { actorId, session } = this.getCombatActor(current);
    assertEncounterMutationAllowed(current.state);
    const character = await this.loadEncounterCharacter(current, actorId);
    if (
      current.version !== input.encounterVersion ||
      this.readEncounter(encounterId) !== current
    )
      throw new Error(
        "O encontro mudou. Recarregue antes de alocar novamente.",
      );
    const state = applyEncounterArrayInput(current.state, session, actorId, character, input);
    if (current.state === state) return clone(current);
    const updated = {
      ...current,
      state,
      session: reconcileArrayMaintenance(current.state, state, session, actorId, character, input.arrayId),
      version: current.version + 1,
      updatedAt: new Date(),
    };
    this.commitEncounterMutation(encounterId, updated);
    persist();
    emit();
    return clone(updated);
  }

  async listSensoryActionOptions(encounterId: string, actorId: string): Promise<EncounterSensoryOptions> {
    const current = this.readEncounter(encounterId);
    if (!current || (current.tabletop ? !this.isAdministrator : current.adminId !== this.userId))
      throw new Error("Somente o administrador do encontro pode consultar as opções sensoriais.");
    if (!current.session || current.status !== "active")
      throw new Error("O encontro não está ativo.");
    const actor = await this.loadEncounterCharacter(current, actorId);
    if (this.readEncounter(encounterId) !== current) throw new Error("O encontro mudou.");
    return selectEncounterSensoryOptions({ ...current, session: current.session }, actorId, actor);
  }

  async listSensoryReceipts(encounterId: string, versions: readonly number[]): Promise<readonly SensoryReceiptView[]> {
    if (versions.length > 20 || versions.some((item) => !Number.isSafeInteger(item) || item < 1)) {
      throw new Error("Informe até 20 versões do encontro.");
    }
    const current = this.readEncounter(encounterId);
    if (!current) return [];
    return localSensoryReceipts.flatMap((receipt) => {
      if (receipt.encounterId !== encounterId || !versions.includes(receipt.actionVersion) ||
          receipt.actionVersion > current.version) return [];
      const view = getSensoryReceiptView(current, this.userId, receipt, this.isAdministrator);
      return view ? [clone(view)] : [];
    });
  }

  async executeSensoryAction(encounterId: string, raw: SensoryEncounterCommand): Promise<SensoryReceiptView> {
    const command = parseSensoryEncounterCommand(raw);
    const current = this.readEncounter(encounterId);
    if (!current || (current.tabletop ? !this.isAdministrator : current.adminId !== this.userId))
      throw new Error("Somente o administrador do encontro pode registrar ações sensoriais.");
    if (!current.session || current.status !== "active" || current.version !== command.expectedVersion)
      throw new Error("O encontro mudou. Confira a ação sensorial novamente.");
    const [actor, recipient] = await Promise.all([
      this.loadEncounterCharacter(current, command.actorId),
      "targetId" in command ? this.loadEncounterCharacter(current, command.targetId) : undefined,
    ]);
    if (this.readEncounter(encounterId) !== current)
      throw new Error("O encontro mudou. Confira a ação sensorial novamente.");
    const scene = { ...current, session: current.session };
    const sourceRows = isSensoryLedgerCommand(command) ? [...localSensoryEffects.entries()]
      .filter(([, row]) => row.encounterId === encounterId)
      .map(([key, row]) => ({ key, effect: readBoundPrivateSensoryEffect(current, row) })) : [];
    const effects = reconcilePrivateSensoryEffects(scene, sourceRows.flatMap(({ effect }) => effect ? [effect] : []));
    const active = new Set(effects);
    const contest = isSensoryChallenge(command) ? command : undefined;
    const keyFor = (targetId: string) => JSON.stringify([encounterId, command.actorId, command.powerId, targetId]);
    const read = (targetId: string) => readSensoryChallenge(current, command.actorId, targetId,
      command.powerId, localSensoryChallenges.get(keyFor(targetId)));
    const contestKey = contest && keyFor(contest.targetId);
    if (contestKey && !localSensoryChallenges.has(contestKey) && localSensoryChallenges.size >= 150)
      throw new Error("Limite de testes sensoriais locais atingido.");
    const challenge = contest && { prior: read(contest.targetId), informant: contest.kind === "observe-illusion" && contest.informedById
      ? read(contest.informedById) : undefined, roll: () => Math.floor(Math.random() * 20) + 1 };
    const result = executeSensoryCommand({ ...current, session: current.session }, command, actor, recipient, effects, challenge);
    const view = getSensoryReceiptView(current, this.userId, result.receipt, this.isAdministrator);
    if (!view) throw new Error("A ação sensorial está indisponível.");
    const mutation = result.effectMutation;
    const key = mutation && JSON.stringify([encounterId, command.actorId, command.powerId]);
    const bound = mutation?.kind === "set" ? bindPrivateSensoryEffect(current, mutation.effect) : undefined;
    if (key && bound && !localSensoryEffects.has(key) && effects.length >= 64)
      throw new Error("O encontro atingiu o limite de efeitos sensoriais.");
    const contestRecord = contest && result.challenge
      ? bindSensoryChallenge(current, contest.actorId, contest.targetId, contest.powerId, result.challenge) : undefined;
    const updated = { ...current, state: result.state, session: result.session ?? current.session,
      version: result.receipt.actionVersion, updatedAt: new Date() };
    this.commitEncounterMutation(encounterId, updated);
    for (const row of sourceRows) {
      if (row.key !== key && (!row.effect || !active.has(row.effect))) localSensoryEffects.delete(row.key);
    }
    if (key) {
      if (bound) localSensoryEffects.set(key, bound);
      else localSensoryEffects.delete(key);
    }
    if (contestKey && contestRecord) localSensoryChallenges.set(contestKey, contestRecord);
    if (localSensoryReceipts.length >= 100) localSensoryReceipts.shift();
    localSensoryReceipts.push(result.receipt);
    persist();
    emit();
    return clone(view);
  }

  async listPersonalPowerOptions(encounterId: string, chosenActorId?: string): Promise<EncounterPersonalPowerOptions> {
    const current = this.readEncounter(encounterId);
    if (!current || !canInspectPersonalPowerOptions(current, this.userId, canManageEncounter(current, this.userId, this.isAdministrator), chosenActorId))
      throw new Error("Somente o titular da ficha ativa ou o mestre do encontro pode consultar essas opções.");
    const actorId = chosenActorId ?? current.state.activeParticipantId;
    const actor = actorId && Object.hasOwn(current.state.participants, actorId) ? current.state.participants[actorId] : undefined;
    const empty = { actorId, version: current.version, powers: [] };
    if (current.status !== "active" || !current.session || !actorId || !actor?.characterId) return empty;
    const owner = getEncounterParticipantUserId(actor);
    if (owner !== current.adminId && !current.participantUserIds.includes(owner)) return empty;
    const sheet = await new LocalCharacterRepository(owner).getCharacter(actor.characterId);
    if (!sheet) return empty;
    if (this.readEncounter(encounterId) !== current) throw new Error("O turno mudou. Abra as opções novamente.");
    return { actorId, version: current.version, powers: listPersonalPowerOptions(current.state, current.session, sheet, actorId),
      ...(canManageEncounter(current, this.userId, this.isAdministrator) ? {
        secondChance: listEncounterSecondChanceOptions(current.state, actorId, sheet),
      } : {}),
      ...(actorId === current.state.activeParticipantId ? {
        extraLimbs: listExtraLimbsGrabOptions(current.state, current.session, actorId, sheet),
      } : {}),
      scenePowers: listSceneControlOptions(current.state, current.session, sheet, actorId,
        canManageEncounter(current, this.userId, this.isAdministrator), false) };
  }

  async listObjectPowerOptions(encounterId: string): Promise<EncounterObjectPowerOptions> {
    const current = this.readEncounter(encounterId);
    if (!current || !canManageEncounter(current, this.userId, this.isAdministrator))
      throw new Error("Só o mestre deste encontro pode consultar essas opções.");
    const actorId = current.state.activeParticipantId;
    const actor = actorId && Object.hasOwn(current.state.participants, actorId) ? current.state.participants[actorId] : undefined;
    const empty = { actorId, version: current.version, powers: [] };
    if (current.status !== "active" || !current.session || !actorId || !actor?.characterId) return empty;
    const owner = getEncounterParticipantUserId(actor);
    if (owner !== current.adminId && !current.participantUserIds.includes(owner)) return empty;
    const sheet = await new LocalCharacterRepository(owner).getCharacter(actor.characterId);
    if (!sheet) return empty;
    if (this.readEncounter(encounterId) !== current) throw new Error("O turno mudou. Abra as opções novamente.");
    return { actorId, version: current.version, powers: listBasicObjectPowerOptions(current.state, current.session, sheet) };
  }

  async listDamageAttackOptions(
    encounterId: string,
  ): Promise<EncounterDamageAttackOptions> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    const { actorId, session } = this.getCombatActor(current);
    const actorCharacter = projectEncounterPowerOptions(
      current.state,
      current.session,
      actorId,
      await this.loadEncounterCharacter(current, actorId),
    );
    const activePowerAttackPenalty =
      current.state.participants[actorId]?.powerAttackManeuver?.penalty;

    return {
      actorId,
      attackTradeoffCaps: getAttackTradeoffCaps(actorCharacter.advantages),
      maxPowerAttackPenalty: hasPowerAttackAdvantage(actorCharacter.advantages)
        ? 5
        : 2,
      ...(activePowerAttackPenalty === undefined
        ? {}
        : { activePowerAttackPenalty }),
      chargeModes: listChargeMovementModes(actorCharacter, { session, participantId: actorId, suppressions: current.state.nullifySuppressions }).map(({ mode, label }) => ({ mode, label })),
      attacks: listCharacterDamageAttackOptions(actorCharacter, {
        session,
        actorId,
        includeOrdinaryUnarmed: true,
      }),
      areaBursts: listCharacterDamageAreaOptions(actorCharacter),
      areaCloseCones: listCharacterDamageCloseConeAreaOptions(actorCharacter),
      areaCloseLines: listCharacterDamageCloseLineAreaOptions(actorCharacter),
      areaRangedBursts: listCharacterDamageRangedAreaOptions(actorCharacter),
      areaRangedLines: listCharacterDamageRangedLineAreaOptions(actorCharacter),
      areaPerceptions: listCharacterDamagePerceptionAreaOptions(actorCharacter),
      areaPerceptionLines:
        listCharacterDamagePerceptionLineAreaOptions(actorCharacter),
      multiattacks: listCharacterDamageMultiattackOptions(actorCharacter),
      splits: listCharacterDamageSplitOptions(actorCharacter),
      secondaries: listCharacterDamageSecondaryOptions(actorCharacter),
      targets: this.listCombatTargets(current, actorId),
      vehicleTargets: listVehicleDamageTargets(current.state, session, actorId),
      objectTargets: this.listObjectDamageTargets(current),
      areaPerceptionTargets: this.listAfflictionAreaTargets(current),
    };
  }

  async executeDamageAttack(
    encounterId: string,
    input: ExecuteEncounterDamageInput,
  ): Promise<EncounterDamageExecution> {
    if ("counteringDeclarationId" in input && input.counteringDeclarationId)
      throw new Error("A contraposição vinculada a um anúncio está disponível apenas em encontros online.");
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    assertEncounterMutationAllowed(current.state);
    const ricochet = "ricochet" in input && input.ricochet ? parseRicochetSelection(input.ricochet) : undefined;
    const routineVersion = "minionRoutineVersion" in input ? input.minionRoutineVersion : undefined;
    if (routineVersion !== undefined && (!Number.isSafeInteger(routineVersion) || routineVersion < 1 ||
        current.version !== routineVersion))
      throw new Error("O encontro mudou. Confirme o ataque de rotina novamente.");
    if (ricochet && current.version !== ricochet.expectedVersion)
      throw new Error("O mapa mudou. Confirme novamente a trajetória de ricochete.");
    const { actorId, session } = this.getCombatActor(current);
    const bonusVersion =
      "extraEffortBonusVersion" in input
        ? input.extraEffortBonusVersion
        : undefined;
    if (bonusVersion !== undefined) {
      if ("mode" in input)
        throw new Error("Esforço Extra exige um ataque direto de Dano.");
      if (
        !Number.isSafeInteger(bonusVersion) ||
        bonusVersion < 0 ||
        current.version !== bonusVersion
      ) {
        throw new Error(
          "O encontro mudou. Revise o ataque antes de usar Esforço Extra.",
        );
      }
    }

    if ("mode" in input && input.mode === "area-perception") {
      const targetEntries = this.listAfflictionAreaTargets(current);
      const [actorCharacter, targetEntriesWithCharacters] = await Promise.all([
        this.loadEncounterCharacter(current, actorId).then((character) =>
          projectDynamicPowers(current.state, actorId, character),
        ),
        Promise.all(
          targetEntries
            .filter(({ participantId }) => participantId !== actorId)
            .map(
              async (entry) =>
                [
                  entry.participantId,
                  await this.loadEncounterCharacter(
                    current,
                    entry.participantId,
                  ),
                ] as const,
            ),
        ),
      ]);
      const result = executeCharacterDamagePerceptionArea(
        current.state,
        session,
        {
          actorId,
          powerId: input.powerId,
          effectId: input.effectId,
          origin: input.geometry.origin,
          perception: input.perception,
          selection: input.selection,
          actorCharacter,
          targetCharacters: Object.fromEntries(targetEntriesWithCharacters),
        },
      );

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    if ("mode" in input && input.mode === "area-perception-line") {
      const targetEntries = this.listAfflictionAreaTargets(current);
      const [actorCharacter, targetEntriesWithCharacters] = await Promise.all([
        this.loadEncounterCharacter(current, actorId).then((character) =>
          projectDynamicPowers(current.state, actorId, character),
        ),
        Promise.all(
          targetEntries
            .filter(({ participantId }) => participantId !== actorId)
            .map(
              async (entry) =>
                [
                  entry.participantId,
                  await this.loadEncounterCharacter(
                    current,
                    entry.participantId,
                  ),
                ] as const,
            ),
        ),
      ]);
      const result = executeCharacterDamagePerceptionLineArea(
        current.state,
        session,
        {
          actorId,
          powerId: input.powerId,
          effectId: input.effectId,
          origin: input.geometry.origin,
          direction: input.geometry.direction,
          perception: input.perception,
          selection: input.selection,
          actorCharacter,
          targetCharacters: Object.fromEntries(targetEntriesWithCharacters),
        },
      );

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    if ("mode" in input && input.mode === "area-ranged-burst") {
      const targetEntries = this.listAfflictionAreaTargets(current).filter(
        ({ participantId }) => participantId !== actorId,
      );
      const [actorCharacter, targetEntriesWithCharacters] = await Promise.all([
        this.loadEncounterCharacter(current, actorId).then((character) =>
          projectDynamicPowers(current.state, actorId, character),
        ),
        Promise.all(
          targetEntries.map(
            async (entry) =>
              [
                entry.participantId,
                await this.loadEncounterCharacter(current, entry.participantId),
              ] as const,
          ),
        ),
      ]);
      const result = executeCharacterDamageRangedArea(current.state, session, {
        actorId,
        powerId: input.powerId,
        effectId: input.effectId,
        origin: input.geometry.origin,
        actorCharacter,
        targetCharacters: Object.fromEntries(targetEntriesWithCharacters),
      });

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    if ("mode" in input && input.mode === "area-ranged-line") {
      const targetEntries = this.listAfflictionAreaTargets(current).filter(
        ({ participantId }) => participantId !== actorId,
      );
      const [actorCharacter, targetEntriesWithCharacters] = await Promise.all([
        this.loadEncounterCharacter(current, actorId).then((character) =>
          projectDynamicPowers(current.state, actorId, character),
        ),
        Promise.all(
          targetEntries.map(
            async (entry) =>
              [
                entry.participantId,
                await this.loadEncounterCharacter(current, entry.participantId),
              ] as const,
          ),
        ),
      ]);
      const result = executeCharacterDamageRangedLineArea(
        current.state,
        session,
        {
          actorId,
          powerId: input.powerId,
          effectId: input.effectId,
          origin: input.geometry.origin,
          direction: input.geometry.direction,
          actorCharacter,
          targetCharacters: Object.fromEntries(targetEntriesWithCharacters),
        },
      );

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    if ("mode" in input && input.mode === "area-burst") {
      const targetEntries = this.listCombatTargets(current, actorId).filter(
        ({ participantId }) =>
          session.participants[participantId]?.kind !== "object",
      );
      const [actorCharacter, targetEntriesWithCharacters] = await Promise.all([
        this.loadEncounterCharacter(current, actorId).then((character) =>
          projectDynamicPowers(current.state, actorId, character),
        ),
        Promise.all(
          targetEntries.map(
            async (entry) =>
              [
                entry.participantId,
                await this.loadEncounterCharacter(current, entry.participantId),
              ] as const,
          ),
        ),
      ]);
      const result = executeCharacterDamageArea(current.state, session, {
        actorId,
        powerId: input.powerId,
        effectId: input.effectId,
        actorCharacter,
        targetCharacters: Object.fromEntries(targetEntriesWithCharacters),
      });

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    if ("mode" in input && input.mode === "area-close-cone") {
      const targetEntries = this.listCombatTargets(current, actorId).filter(
        ({ participantId }) =>
          session.participants[participantId]?.kind !== "object",
      );
      const [actorCharacter, targetEntriesWithCharacters] = await Promise.all([
        this.loadEncounterCharacter(current, actorId).then((character) =>
          projectDynamicPowers(current.state, actorId, character),
        ),
        Promise.all(
          targetEntries.map(
            async (entry) =>
              [
                entry.participantId,
                await this.loadEncounterCharacter(current, entry.participantId),
              ] as const,
          ),
        ),
      ]);
      const result = executeCharacterDamageCloseConeArea(
        current.state,
        session,
        {
          actorId,
          powerId: input.powerId,
          effectId: input.effectId,
          direction: input.geometry.direction,
          actorCharacter,
          targetCharacters: Object.fromEntries(targetEntriesWithCharacters),
        },
      );

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    if ("mode" in input && input.mode === "area-close-line") {
      const targetEntries = this.listCombatTargets(current, actorId).filter(
        ({ participantId }) =>
          session.participants[participantId]?.kind !== "object",
      );
      const [actorCharacter, targetEntriesWithCharacters] = await Promise.all([
        this.loadEncounterCharacter(current, actorId).then((character) =>
          projectDynamicPowers(current.state, actorId, character),
        ),
        Promise.all(
          targetEntries.map(
            async (entry) =>
              [
                entry.participantId,
                await this.loadEncounterCharacter(current, entry.participantId),
              ] as const,
          ),
        ),
      ]);
      const result = executeCharacterDamageCloseLineArea(
        current.state,
        session,
        {
          actorId,
          powerId: input.powerId,
          effectId: input.effectId,
          direction: input.geometry.direction,
          actorCharacter,
          targetCharacters: Object.fromEntries(targetEntriesWithCharacters),
        },
      );

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    if ("mode" in input && input.mode === "secondary") {
      const targetId = input.targetId.trim();
      if (!targetId || targetId === actorId) {
        throw new Error("o alvo do Dano com Efeito Secundário é inválido");
      }
      const [actorCharacter, targetCharacter] = await Promise.all([
        this.loadEncounterCharacter(current, actorId).then((character) =>
          projectDynamicPowers(current.state, actorId, character),
        ),
        this.loadEncounterCharacter(current, targetId),
      ]);
      const result = executeCharacterDamageSecondary(current.state, session, {
        actorId,
        targetId,
        powerId: input.powerId,
        effectId: input.effectId,
        actorCharacter,
        targetCharacter,
      });

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    if ("mode" in input && input.mode === "split") {
      const targetIds = input.targetIds.map((targetId) => targetId.trim());
      if (
        targetIds.length < 2 ||
        targetIds.some((targetId) => !targetId || targetId === actorId)
      ) {
        throw new Error("os alvos do Dano Dividido são inválidos");
      }
      if (
        !Array.isArray(input.targetRanks) ||
        input.targetRanks.length !== targetIds.length
      ) {
        throw new Error("as graduações do Dano Dividido são inválidas");
      }
      const [actorCharacter, targetEntries] = await Promise.all([
        this.loadEncounterCharacter(current, actorId).then((character) =>
          projectDynamicPowers(current.state, actorId, character),
        ),
        Promise.all(
          targetIds.map(
            async (targetId) =>
              [
                targetId,
                await this.loadEncounterCharacter(current, targetId),
              ] as const,
          ),
        ),
      ]);
      const result = executeCharacterDamageSplit(current.state, session, {
        actorId,
        targetIds,
        targetRanks: input.targetRanks,
        powerId: input.powerId,
        effectId: input.effectId,
        ...(input.powerAttackPenalty === undefined
          ? {}
          : { powerAttackPenalty: input.powerAttackPenalty }),
        actorCharacter,
        targetCharacters: Object.fromEntries(targetEntries),
      });

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    if ("mode" in input && input.mode === "multiattack") {
      const targetIds = input.targetIds.map((targetId) => targetId.trim());
      if (
        targetIds.length < 2 ||
        targetIds.some((targetId) => !targetId || targetId === actorId)
      ) {
        throw new Error("os alvos do Multiataque são inválidos");
      }
      const [actorCharacter, targetEntries] = await Promise.all([
        this.loadEncounterCharacter(current, actorId).then((character) =>
          projectDynamicPowers(current.state, actorId, character),
        ),
        Promise.all(
          targetIds.map(
            async (targetId) =>
              [
                targetId,
                await this.loadEncounterCharacter(current, targetId),
              ] as const,
          ),
        ),
      ]);
      const result = executeCharacterDamageMultiattack(current.state, session, {
        actorId,
        targetIds,
        powerId: input.powerId,
        effectId: input.effectId,
        ...(input.powerAttackPenalty === undefined
          ? {}
          : { powerAttackPenalty: input.powerAttackPenalty }),
        actorCharacter,
        targetCharacters: Object.fromEntries(targetEntries),
      });

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    if ("mode" in input && input.mode === "vehicle") {
      const targetId = input.targetId.trim();
      const actorCharacter = await this.loadEncounterCharacter(
        current,
        actorId,
      );
      const result = executeVehicleDamageAttack(current.state, session, {
        actorId,
        targetId,
        vehicleAssetId: input.vehicleAssetId,
        powerId: input.powerId,
        effectId: input.effectId,
        damageMode: input.damageMode,
        actorCharacter,
      });

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    if ("mode" in input && input.mode === "object") {
      const targetId = input.targetId.trim();
      const target = current.state.participants[targetId];
      if (!targetId || targetId === actorId || target?.kind !== "object") {
        throw new Error("o alvo de ataque contra objeto é inválido");
      }
      const actorCharacter = await this.loadEncounterCharacter(
        current,
        actorId,
      );
      const holderCharacter =
        target.heldByParticipantId === undefined
          ? undefined
          : await this.loadEncounterCharacter(
              current,
              target.heldByParticipantId,
            );
      const result = executeInanimateObjectDamageAttack(
        current.state,
        session,
        {
          actorId,
          targetId,
          powerId: input.powerId,
          effectId: input.effectId,
          objectAttackMode: input.objectAttackMode,
          intent: input.intent,
          actorCharacter,
          ...(holderCharacter === undefined ? {} : { holderCharacter }),
        },
      );

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    const targetId = "targetId" in input ? input.targetId.trim() : "";
    if (!targetId || targetId === actorId) {
      throw new Error("o alvo do ataque é inválido");
    }

    const [actorCharacter, targetCharacter] = await Promise.all([
      this.loadEncounterCharacter(current, actorId).then((character) =>
        projectDynamicPowers(current.state, actorId, character),
      ),
      this.loadEncounterCharacter(current, targetId),
    ]);
    const eligibleIds = await resolveConfiguredInterposerIds(current.state, targetId, (id) =>
      this.loadEncounterCharacter(current, id).catch(() => undefined));
    if (this.readEncounter(encounterId) !== current)
      throw new Error("O encontro mudou. Recarregue antes de atacar.");
    const stance = readAttackTradeoffSubmission({
      attackTradeoff: "attackTradeoff" in input ? input.attackTradeoff : undefined,
      attackTradeoffVersion: "attackTradeoffVersion" in input ? input.attackTradeoffVersion : undefined,
    });
    if (stance.attackTradeoffVersion !== undefined && stance.attackTradeoffVersion !== current.version)
      throw new Error("O encontro mudou. Confirme a manobra novamente.");
    const result = executeCharacterDamageAttack(
      current.state,
      session,
      {
        actorId,
        targetId,
        powerId: input.powerId,
        effectId: input.effectId,
        ...(routineVersion === undefined ? {} : { minionRoutine: true as const }),
        redirectSourceVersion: current.version,
        ...(ricochet ? { ricochetWaypoints: ricochet.waypoints } : {}),
        attackTradeoff: stance.attackTradeoff,
        ...(input.powerAttackPenalty === undefined
          ? {}
          : { powerAttackPenalty: input.powerAttackPenalty }),
        actorCharacter,
        targetCharacter,
        ...(bonusVersion === undefined
          ? {}
          : { extraEffortBonus: true as const }),
        ...("chargeDestination" in input && input.chargeDestination !== undefined
          ? { chargeDestination: input.chargeDestination }
          : {}),
        ...("chargeMode" in input && input.chargeMode !== undefined
          ? { chargeMode: input.chargeMode }
          : {}),
      },
      undefined,
      { id: String(current.version + 1), eligibleIds },
    );

    const updated: EncounterDocument = {
      ...current,
      state: result.encounter,
      session: result.session,
      version: current.version + 1,
      updatedAt: new Date(),
    };
    this.commitEncounterMutation(encounterId, updated);
    persist();
    emit();
    return { encounter: clone(updated), summary: clone(result.summary) };
  }

  async listCureOptions(encounterId: string): Promise<EncounterCureOptions> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    const { actorId, session } = this.getCombatActor(current);
    const actorCharacter = projectEncounterPowerOptions(
      current.state,
      current.session,
      actorId,
      await this.loadEncounterCharacter(current, actorId),
    );
    const options = listCharacterCureOptions(
      actorCharacter,
      this.listCureTargets(current),
      { encounter: current.state, actorId, session },
    );
    const empathetic = listCharacterCureEmpatheticOptions(
      actorCharacter,
      this.listCureTargets(current).filter(
        ({ participantId }) =>
          current.session?.participants[participantId]?.kind === "character",
      ),
    );
    const energizing = listCharacterCureEnergizingOptions(
      actorCharacter,
      this.listCureTargets(current).filter(
        ({ participantId }) =>
          current.session?.participants[participantId]?.kind === "character",
      ),
    );
    const diseasePoison = listCharacterCureDiseasePoisonOptions(
      actorCharacter,
      this.listCureTargets(current).filter(
        ({ participantId }) =>
          current.session?.participants[participantId]?.kind === "character",
      ),
    );
    const diseasePoisonArea = listCharacterCureDiseasePoisonAreaOptions(
      actorCharacter,
      this.listCureTargets(current).filter(
        ({ participantId }) =>
          current.session?.participants[participantId]?.kind === "character",
      ),
    );
    const area = listCharacterCureAreaOptions(
      actorCharacter,
      this.listCureTargets(current).filter(
        ({ participantId }) =>
          current.session?.participants[participantId]?.kind === "character",
      ),
    );
    const stabilizeArea = listCharacterCureStabilizeAreaOptions(
      actorCharacter,
      this.listCureStabilizeAreaTargets(current),
    );
    const characterTargets = this.listCureTargets(current).filter(
      ({ participantId }) =>
        participantId !== actorId &&
        current.session?.participants[participantId]?.kind === "character",
    );
    const sourceEntries = await Promise.all(
      this.listCureTargets(current)
        .filter(
          ({ participantId }) =>
            current.session?.participants[participantId]?.kind === "character",
        )
        .map(async ({ participantId }) => {
          try {
            return [
              participantId,
              projectDynamicPowers(
                current.state,
                participantId,
                await this.loadEncounterCharacter(current, participantId),
              ),
            ] as const;
          } catch {
            return null;
          }
        }),
    );
    const afflictionRecovery = listCharacterCureAfflictionRecoveryOptions(
      actorCharacter,
      session,
      characterTargets,
      Object.fromEntries(
        sourceEntries.filter(
          (entry): entry is readonly [string, CharacterDocument] =>
            entry !== null,
        ),
      ),
    );
    const resurrection = listCharacterCureResurrectionOptions(
      actorCharacter,
      session,
      characterTargets,
    );
    const distance = listCharacterCureAtDistanceOptions(
      actorCharacter,
      this.listCombatTargets(current, actorId).filter(
        ({ participantId }) =>
          current.session?.participants[participantId]?.kind === "character",
      ),
    );
    const perception = listCharacterCureAtPerceptionOptions(
      actorCharacter,
      this.listCombatTargets(current, actorId).filter(
        ({ participantId }) =>
          current.session?.participants[participantId]?.kind === "character",
      ),
    );
    const restorative = listCharacterCureRestorativeOptions(
      actorCharacter,
      this.listCureRestorativeTargets(current),
    );
    const persistentRestorative = listCharacterCureRestorativePersistentOptions(
      actorCharacter,
      this.listCureRestorativeTargets(current),
    );

    return {
      actorId,
      cures: options.cures,
      empatheticCures: empathetic.empatheticCures,
      energizingCures: energizing.energizingCures,
      diseasePoisonCures: diseasePoison.diseasePoisonCures,
      diseasePoisonAreaCures: diseasePoisonArea.diseasePoisonAreaCures,
      areaCures: area.areaCures,
      stabilizeAreaCures: stabilizeArea.stabilizeAreaCures,
      afflictionRecoveryCures: afflictionRecovery,
      resurrections: resurrection.resurrections,
      distanceCures: distance.distanceCures,
      perceptionCures: perception.perceptionCures,
      stabilizations: listCharacterCureStabilizeOptions(
        actorCharacter,
        this.listCureStabilizeTargets(current),
      ).stabilizations,
      restorations: restorative.restorations,
      persistentRestorations: persistentRestorative.restorations,
      targets: options.targets,
      empatheticTargets: empathetic.targets,
      energizingTargets: energizing.targets,
      diseasePoisonTargets: diseasePoison.targets,
      diseasePoisonAreaTargets: diseasePoisonArea.targets,
      areaTargets: area.targets,
      stabilizeAreaTargets: stabilizeArea.stabilizeAreaTargets,
      distanceTargets: distance.targets,
      perceptionTargets: perception.targets,
      stabilizationTargets: this.listCureStabilizeTargets(current),
      resurrectionTargets: resurrection.targets,
    };
  }

  async executeCure(
    encounterId: string,
    input: ExecuteEncounterCureInput,
  ): Promise<EncounterCureExecution> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    assertEncounterMutationAllowed(current.state);
    if (input.mode === undefined && input.expectedVersion !== undefined &&
        input.expectedVersion !== current.version) {
      throw new Error("A mesa mudou. Abra o menu do alvo novamente.");
    }
    const { actorId, session } = this.getCombatActor(current);

    if (input.mode === "resurrection") {
      if (
        !Number.isInteger(input.minutesSinceDeath) ||
        input.minutesSinceDeath < 0
      ) {
        throw new Error(
          "os minutos desde a morte devem ser um inteiro não negativo",
        );
      }
      const [actorCharacter, targetCharacter] = await Promise.all([
        this.loadEncounterCharacter(current, actorId).then((character) =>
          projectDynamicPowers(current.state, actorId, character),
        ),
        this.loadEncounterCharacter(current, input.targetId),
      ]);
      const result = executeCharacterCureResurrection(current.state, session, {
        actorId,
        targetId: input.targetId,
        powerId: input.powerId,
        effectId: input.effectId,
        minutesSinceDeath: input.minutesSinceDeath,
        actorCharacter,
        targetCharacter,
      });

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    if (input.mode === "affliction-recovery") {
      const targetId = input.targetId.trim();
      const sourceParticipantId = input.afflictionSourceParticipantId.trim();
      const afflictionPowerId = input.afflictionPowerId.trim();
      const afflictionEffectId = input.afflictionEffectId.trim();
      if (
        !targetId ||
        !sourceParticipantId ||
        !afflictionPowerId ||
        !afflictionEffectId
      ) {
        throw new Error("a recuperação de Aflição é inválida");
      }
      const [actorCharacter, targetCharacter, afflictionSourceCharacter] =
        await Promise.all([
          this.loadEncounterCharacter(current, actorId).then((character) =>
            projectDynamicPowers(current.state, actorId, character),
          ),
          this.loadEncounterCharacter(current, targetId),
          this.loadEncounterCharacter(current, sourceParticipantId),
        ]);
      const result = executeCharacterCureAfflictionRecovery(
        current.state,
        session,
        {
          actorId,
          targetId,
          powerId: input.powerId,
          effectId: input.effectId,
          afflictionSourceParticipantId: sourceParticipantId,
          afflictionPowerId,
          afflictionEffectId,
          actorCharacter,
          targetCharacter,
          afflictionSourceCharacter,
        },
      );

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    if (input.mode === "area") {
      if (
        !Array.isArray(input.targetIds) ||
        input.targetIds.length === 0 ||
        input.targetIds.some(
          (targetId) => typeof targetId !== "string" || !targetId.trim(),
        )
      ) {
        throw new Error("os alvos da Cura em Área são inválidos");
      }
      const targetIds = input.targetIds.map((targetId) => targetId.trim());
      const [actorCharacter, targetEntries] = await Promise.all([
        this.loadEncounterCharacter(current, actorId).then((character) =>
          projectDynamicPowers(current.state, actorId, character),
        ),
        Promise.all(
          targetIds.map(
            async (targetId) =>
              [
                targetId,
                await this.loadEncounterCharacter(current, targetId),
              ] as const,
          ),
        ),
      ]);
      const result = executeCharacterCureArea(current.state, session, {
        actorId,
        targetIds,
        powerId: input.powerId,
        effectId: input.effectId,
        actorCharacter,
        targetCharacters: Object.fromEntries(targetEntries),
      });

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    if (input.mode === "disease-poison-area") {
      if (
        !Array.isArray(input.targetIds) ||
        input.targetIds.length === 0 ||
        input.targetIds.some(
          (targetId) => typeof targetId !== "string" || !targetId.trim(),
        )
      ) {
        throw new Error("os alvos da Cura em Área são inválidos");
      }
      const targetIds = input.targetIds.map((targetId) => targetId.trim());
      const [actorCharacter, targetEntries] = await Promise.all([
        this.loadEncounterCharacter(current, actorId).then((character) =>
          projectDynamicPowers(current.state, actorId, character),
        ),
        Promise.all(
          targetIds.map(
            async (targetId) =>
              [
                targetId,
                await this.loadEncounterCharacter(current, targetId),
              ] as const,
          ),
        ),
      ]);
      const result = executeCharacterCureDiseasePoisonArea(
        current.state,
        session,
        {
          actorId,
          targetIds,
          powerId: input.powerId,
          effectId: input.effectId,
          actorCharacter,
          targetCharacters: Object.fromEntries(targetEntries),
        },
      );

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    if (input.mode === "stabilize-area") {
      if (
        !Array.isArray(input.targetIds) ||
        input.targetIds.length === 0 ||
        input.targetIds.some(
          (targetId) => typeof targetId !== "string" || !targetId.trim(),
        )
      ) {
        throw new Error("os alvos de Estabilizar em Área são inválidos");
      }
      const targetIds = input.targetIds.map((targetId) => targetId.trim());
      const [actorCharacter, targetEntries] = await Promise.all([
        this.loadEncounterCharacter(current, actorId).then((character) =>
          projectDynamicPowers(current.state, actorId, character),
        ),
        Promise.all(
          targetIds.map(
            async (targetId) =>
              [
                targetId,
                await this.loadEncounterCharacter(current, targetId),
              ] as const,
          ),
        ),
      ]);
      const result = executeCharacterCureStabilizeArea(current.state, session, {
        actorId,
        targetIds,
        powerId: input.powerId,
        effectId: input.effectId,
        actorCharacter,
        targetCharacters: Object.fromEntries(targetEntries),
      });

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    const targetId = input.targetId.trim();
    if (!targetId) {
      throw new Error("o alvo de Cura é inválido");
    }

    let [actorCharacter, targetCharacter] = await Promise.all([
      this.loadEncounterCharacter(current, actorId).then((character) =>
        projectDynamicPowers(current.state, actorId, character),
      ),
      this.loadEncounterCharacter(current, targetId),
    ]);
    if (input.mode === undefined && input.expectedVersion !== undefined &&
        this.readEncounter(encounterId)?.version !== input.expectedVersion) {
      throw new Error("A mesa mudou. Abra o menu do alvo novamente.");
    }
    if (input.mode === undefined && input.expectedVersion !== undefined) {
      // Local sheets can change without advancing the encounter revision.
      // Re-read both in the same synchronous turn as resolution, not across awaits.
      const actorSnapshot = new LocalCharacterRepository(actorCharacter.userId)
        .readCharacterSnapshot(actorCharacter.id);
      const targetSnapshot = new LocalCharacterRepository(targetCharacter.userId)
        .readCharacterSnapshot(targetCharacter.id);
      if (!actorSnapshot || !targetSnapshot)
        throw new Error("Uma ficha mudou. Abra o menu do alvo novamente.");
      actorCharacter = projectDynamicPowers(current.state, actorId, actorSnapshot);
      targetCharacter = targetSnapshot;
    }
    const result =
      input.mode === "disease-poison"
        ? executeCharacterCureDiseasePoison(current.state, session, {
            actorId,
            targetId,
            powerId: input.powerId,
            effectId: input.effectId,
            actorCharacter,
            targetCharacter,
          })
        : input.mode === "energizing"
          ? executeCharacterCureEnergizing(current.state, session, {
              actorId,
              targetId,
              powerId: input.powerId,
              effectId: input.effectId,
              actorCharacter,
              targetCharacter,
            })
          : input.mode === "empathetic"
            ? executeCharacterCureEmpathetic(current.state, session, {
                actorId,
                targetId,
                powerId: input.powerId,
                effectId: input.effectId,
                actorCharacter,
                targetCharacter,
              })
            : input.mode === "at-distance"
              ? executeCharacterCureAtDistance(current.state, session, {
                  actorId,
                  targetId,
                  powerId: input.powerId,
                  effectId: input.effectId,
                  actorCharacter,
                  targetCharacter,
                })
              : input.mode === "at-perception"
                ? executeCharacterCureAtPerception(current.state, session, {
                    actorId,
                    targetId,
                    powerId: input.powerId,
                    effectId: input.effectId,
                    actorCharacter,
                    targetCharacter,
                  })
                : input.mode === "stabilize"
                  ? executeCharacterCureStabilize(current.state, session, {
                      actorId,
                      targetId,
                      powerId: input.powerId,
                      effectId: input.effectId,
                      actorCharacter,
                    })
                  : input.mode === "restorative"
                    ? executeCharacterCureRestorative(current.state, session, {
                        actorId,
                        targetId,
                        powerId: input.powerId,
                        effectId: input.effectId,
                        traitId: input.traitId ?? "",
                        actorCharacter,
                      })
                    : input.mode === "restorative-persistent"
                      ? executeCharacterCureRestorativePersistent(
                          current.state,
                          session,
                          {
                            actorId,
                            targetId,
                            powerId: input.powerId,
                            effectId: input.effectId,
                            traitId: input.traitId ?? "",
                            actorCharacter,
                          },
                        )
                      : executeCharacterCure(current.state, session, {
                          actorId,
                          targetId,
                          powerId: input.powerId,
                          effectId: input.effectId,
                          actorCharacter,
                        });

    const updated: EncounterDocument = {
      ...current,
      state: result.encounter,
      session: result.session,
      version: current.version + 1,
      updatedAt: new Date(),
    };
    this.commitEncounterMutation(encounterId, updated);
    persist();
    emit();
    return { encounter: clone(updated), summary: clone(result.summary) };
  }

  async listNullifyAttackOptions(
    encounterId: string,
  ): Promise<EncounterNullifyAttackOptions> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    const { actorId } = this.getCombatActor(current);
    const actorCharacter = projectEncounterPowerOptions(
      current.state,
      current.session,
      actorId,
      await this.loadEncounterCharacter(current, actorId),
    );
    const targets = await Promise.all(
      this.listCombatTargets(current, actorId).map(async (target) => ({
        ...target,
        character: projectEncounterPowerOptions(
          current.state, current.session, target.participantId,
          await this.loadEncounterCharacter(current, target.participantId),
        ),
      })),
    );
    const options = listCharacterNullifyOptions(actorCharacter, targets, {
      session: current.session,
      allowBroad: current.adminId.trim() !== "",
    });

    return {
      actorId,
      attacks: options.attacks,
      targets: options.targets,
    };
  }

  async executeNullifyAttack(
    encounterId: string,
    input: ExecuteEncounterNullifyInput,
  ): Promise<EncounterNullifyAttackExecution> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    assertEncounterMutationAllowed(current.state);
    const { actorId, session } = this.getCombatActor(current);
    const targetId = input.targetId.trim();
    if (!targetId || targetId === actorId) {
      throw new Error("o alvo de Nulificar é inválido");
    }

    const [actorCharacter, targetCharacter] = await Promise.all([
      this.loadEncounterCharacter(current, actorId).then((character) =>
        projectDynamicPowers(current.state, actorId, character),
      ),
      this.loadEncounterCharacter(current, targetId),
    ]);
    const actorPower = actorCharacter.powers.find(
      (power) => power.id === input.powerId,
    );
    const broadAuthorization =
      actorPower === undefined
        ? undefined
        : createCharacterNullifyBroadAuthorization(
            current.adminId,
            actorPower,
            input.effectId,
            projectEncounterPowerOptions(current.state, session, targetId, targetCharacter),
            input.targetPowerId,
            input.targetEffectId,
          );
    const result = executeCharacterNullify(current.state, session, {
      actorId,
      targetId,
      powerId: input.powerId,
      effectId: input.effectId,
      targetPowerId: input.targetPowerId,
      targetEffectId: input.targetEffectId,
      actorCharacter,
      targetCharacter,
      ...(broadAuthorization === undefined ? {} : { broadAuthorization }),
    });

    const updated: EncounterDocument = {
      ...current,
      state: result.encounter,
      session: result.session,
      version: current.version + 1,
      updatedAt: new Date(),
    };
    this.commitEncounterMutation(encounterId, updated);
    persist();
    emit();
    return { encounter: clone(updated), summary: clone(result.summary) };
  }

  async listNullifyAreaOptions(
    encounterId: string,
  ): Promise<EncounterNullifyAreaOptions> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    const { actorId } = this.getCombatActor(current);
    const actorCharacter = projectEncounterPowerOptions(
      current.state,
      current.session,
      actorId,
      await this.loadEncounterCharacter(current, actorId),
    );
    const targets = await Promise.all(
      this.listCombatTargets(current, actorId).map(async (target) => ({
        ...target,
        character: projectEncounterPowerOptions(
          current.state, current.session, target.participantId,
          await this.loadEncounterCharacter(current, target.participantId),
        ),
      })),
    );
    const options = listCharacterNullifyAreaOptions(actorCharacter, targets);

    return {
      actorId,
      attacks: options.attacks,
      targets: options.targets,
    };
  }

  async executeNullifyArea(
    encounterId: string,
    input: ExecuteEncounterNullifyAreaInput,
  ): Promise<EncounterNullifyAreaExecution> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    assertEncounterMutationAllowed(current.state);
    const expectedVersion = input.expectedVersion;
    const assertBoardVersion = (version: number | undefined) => {
      if (expectedVersion !== undefined && expectedVersion !== version) {
        throw new Error("O encontro mudou; selecione a origem novamente.");
      }
    };
    const geometry = input.geometry?.shape === "perception" ? structuredClone(input.geometry) : input.geometry;
    const perception = geometry?.shape === "perception" ? geometry : undefined;
    const elevation = geometry && "elevation" in geometry ? geometry.elevation : undefined;
    const perceptionVersion = perception?.expectedVersion;
    const assertPerceptionVersion = (version: number | undefined) => {
      if (!perception) return;
      if (typeof perceptionVersion !== "number" || !Number.isSafeInteger(perceptionVersion) || perceptionVersion < 1)
        throw new Error("Confirme a percepção na versão atual do encontro.");
      if (perceptionVersion !== version)
        throw new Error("O encontro mudou; confirme novamente quem percebe a origem.");
    };
    assertPerceptionVersion(current.version);
    if (elevation && !canManageEncounter(current, this.userId, this.isAdministrator))
      throw new Error("Somente o mestre pode confirmar elevação.");
    if (elevation && current.version !== elevation.expectedVersion)
      throw new Error("O encontro mudou; confirme as alturas novamente.");
    const { actorId, session } = this.getCombatActor(current);
    assertBoardVersion(current.version);
    if (
      !Array.isArray(input.targets) ||
      input.targets.length === 0 ||
      input.targets.some(
        (target) =>
          typeof target.targetId !== "string" ||
          !target.targetId.trim() ||
          typeof target.targetPowerId !== "string" ||
          !target.targetPowerId.trim() ||
          typeof target.targetEffectId !== "string" ||
          !target.targetEffectId.trim(),
      )
    ) {
      throw new Error("os alvos de Nulificar em Área são inválidos");
    }
    const targets = input.targets.map((target) => ({
      targetId: target.targetId.trim(),
      targetPowerId: target.targetPowerId.trim(),
      targetEffectId: target.targetEffectId.trim(),
    }));
    if (
      new Set(targets.map((target) => target.targetId)).size !== targets.length
    ) {
      throw new Error("os alvos de Nulificar em Área devem ser únicos");
    }
    if (targets.some((target) => target.targetId === actorId)) {
      throw new Error(
        "o participante ativo não pode ser alvo de Nulificar em Área",
      );
    }

    const [actorCharacter, targetEntries] = await Promise.all([
      this.loadEncounterCharacter(current, actorId).then((character) =>
        projectDynamicPowers(current.state, actorId, character),
      ),
      Promise.all(
        (geometry
          ? this.listCombatTargets(current, actorId).map(
              (target) => target.participantId,
            )
          : targets.map((target) => target.targetId)
        ).map(
          async (targetId) =>
            [
              targetId,
              await this.loadEncounterCharacter(current, targetId),
            ] as const,
        ),
      ),
    ]);
    const latestVersion = this.readEncounter(encounterId)?.version;
    assertBoardVersion(latestVersion);
    assertPerceptionVersion(latestVersion);
    if (elevation && latestVersion !== current.version)
      throw new Error("O encontro mudou; confirme as alturas novamente.");
    const result = executeCharacterNullifyArea(current.state, session, {
      actorId,
      powerId: input.powerId,
      effectId: input.effectId,
      targets,
      actorCharacter,
      targetCharacters: Object.fromEntries(targetEntries),
      ...(geometry === undefined ? {} : { geometry }),
      ...(input.perception === undefined
        ? {}
        : { perception: input.perception }),
    });

    const updated: EncounterDocument = {
      ...current,
      state: result.encounter,
      session: result.session,
      version: current.version + 1,
      updatedAt: new Date(),
    };
    this.commitEncounterMutation(encounterId, updated);
    persist();
    emit();
    return { encounter: clone(updated), summary: clone(result.summary) };
  }

  async listNullifySimultaneousOptions(
    encounterId: string,
  ): Promise<EncounterNullifySimultaneousOptions> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    const { actorId } = this.getCombatActor(current);
    const actorCharacter = projectEncounterPowerOptions(
      current.state,
      current.session,
      actorId,
      await this.loadEncounterCharacter(current, actorId),
    );
    const targets = await Promise.all(
      this.listCombatTargets(current, actorId).map(async (target) => ({
        ...target,
        character: projectEncounterPowerOptions(
          current.state, current.session, target.participantId,
          await this.loadEncounterCharacter(current, target.participantId),
        ),
      })),
    );
    const options = listCharacterNullifySimultaneousOptions(
      actorCharacter,
      targets,
    );

    return {
      actorId,
      attacks: options.attacks,
      targets: options.targets,
    };
  }

  async executeNullifySimultaneous(
    encounterId: string,
    input: ExecuteEncounterNullifySimultaneousInput,
  ): Promise<EncounterNullifySimultaneousExecution> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    assertEncounterMutationAllowed(current.state);
    const { actorId, session } = this.getCombatActor(current);
    const targetId = input.targetId.trim();
    if (!targetId || targetId === actorId) {
      throw new Error("o alvo de Nulificar Simultâneo é inválido");
    }

    const [actorCharacter, targetCharacter] = await Promise.all([
      this.loadEncounterCharacter(current, actorId).then((character) =>
        projectDynamicPowers(current.state, actorId, character),
      ),
      this.loadEncounterCharacter(current, targetId),
    ]);
    const result = executeCharacterNullifySimultaneous(current.state, session, {
      actorId,
      targetId,
      powerId: input.powerId,
      effectId: input.effectId,
      actorCharacter,
      targetCharacter,
      targetEffectIds: input.targetEffectIds,
    });

    const updated: EncounterDocument = {
      ...current,
      state: result.encounter,
      session: result.session,
      version: current.version + 1,
      updatedAt: new Date(),
    };
    this.commitEncounterMutation(encounterId, updated);
    persist();
    emit();
    return { encounter: clone(updated), summary: clone(result.summary) };
  }

  async listAfflictionAttackOptions(
    encounterId: string,
  ): Promise<EncounterAfflictionAttackOptions> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    const { actorId, session } = this.getCombatActor(current);
    const actorCharacter = projectEncounterPowerOptions(
      current.state,
      current.session,
      actorId,
      await this.loadEncounterCharacter(current, actorId),
    );

    const targets = this.listCombatTargets(current, actorId);
    return {
      actorId,
      attacks: withDirectPowerTargets(
        [
          ...listCharacterAfflictionAttackOptions(actorCharacter),
          ...listMountedAfflictionAttackOptions(
            current.state,
            session,
            actorId,
            actorCharacter,
          ),
        ], targets, current.state, session, actorId, actorCharacter,
      ),
      secondaries: listCharacterAfflictionSecondaryOptions(actorCharacter),
      multiattacks: listCharacterAfflictionMultiattackOptions(actorCharacter),
      splits: listCharacterAfflictionSplitOptions(actorCharacter),
      targets,
      areaPerceptions: listCharacterAfflictionAreaOptions(actorCharacter),
      areaTargets: this.listAfflictionAreaTargets(current),
      attackTradeoffCaps: getAttackTradeoffCaps(actorCharacter.advantages),
      maxPowerAttackPenalty: hasPowerAttackAdvantage(actorCharacter.advantages)
        ? 5
        : 2,
      ...(current.state.participants[actorId]?.powerAttackManeuver?.penalty ===
      undefined
        ? {}
        : {
            activePowerAttackPenalty:
              current.state.participants[actorId]!.powerAttackManeuver!.penalty,
          }),
    };
  }

  async executeAfflictionAttack(
    encounterId: string,
    input: ExecuteEncounterAfflictionInput,
  ): Promise<EncounterAfflictionAttackExecution> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    if ("expectedVersion" in input && input.expectedVersion !== undefined && input.expectedVersion !== current.version) {
      throw new Error("A mesa mudou. Abra o menu do alvo de novo.");
    }
    assertEncounterMutationAllowed(current.state);
    const { actorId, session } = this.getCombatActor(current);

    if ("mode" in input && input.mode === "area-perception") {
      const areaTargets = this.listAfflictionAreaTargets(current);
      const targetEntries = await Promise.all(
        areaTargets.map(
          async (target) =>
            [
              target.participantId,
              await this.loadEncounterCharacter(current, target.participantId),
            ] as const,
        ),
      );
      const actorCharacter = targetEntries.find(
        ([participantId]) => participantId === actorId,
      )?.[1];
      if (!actorCharacter) {
        throw new Error("a ficha do participante ativo não pôde ser carregada");
      }
      if (this.readEncounter(encounterId) !== current) throw new Error("O encontro mudou antes do ataque.");
      const result = executeCharacterAfflictionArea(current.state, session, {
        actorId,
        maintenanceOccurrenceId: `area:version:${current.version + 1}`,
        powerId: input.powerId,
        effectId: input.effectId,
        origin: input.geometry.origin,
        perception: input.perception,
        actorCharacter,
        targetCharacters: Object.fromEntries(
          targetEntries.filter(([participantId]) => participantId !== actorId),
        ),
      });

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    if ("mode" in input && input.mode === "secondary") {
      const targetId = input.targetId.trim();
      if (!targetId || targetId === actorId) {
        throw new Error("o alvo da Aflição com Efeito Secundário é inválido");
      }
      const [actorCharacter, targetCharacter] = await Promise.all([
        this.loadEncounterCharacter(current, actorId).then((character) =>
          projectDynamicPowers(current.state, actorId, character),
        ),
        this.loadEncounterCharacter(current, targetId),
      ]);
      const result = executeCharacterAfflictionSecondary(
        current.state,
        session,
        {
          actorId,
          targetId,
          powerId: input.powerId,
          effectId: input.effectId,
          conditionInstanceIdPrefix: `encounter:${encounterId}:version:${current.version + 1}:secondary-affliction:${actorId}:${targetId}`,
          actorCharacter,
          targetCharacter,
        },
      );

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    if ("mode" in input && input.mode === "split") {
      const targetIds = input.targetIds.map((targetId) => targetId.trim());
      if (
        targetIds.length < 2 ||
        targetIds.some((targetId) => !targetId || targetId === actorId) ||
        new Set(targetIds).size !== targetIds.length
      ) {
        throw new Error("os alvos da Aflição Dividida são inválidos");
      }
      const [actorCharacter, targetEntries] = await Promise.all([
        this.loadEncounterCharacter(current, actorId).then((character) =>
          projectDynamicPowers(current.state, actorId, character),
        ),
        Promise.all(
          targetIds.map(
            async (targetId) =>
              [
                targetId,
                await this.loadEncounterCharacter(current, targetId),
              ] as const,
          ),
        ),
      ]);
      const result = executeCharacterAfflictionSplit(current.state, session, {
        actorId,
        targetIds,
        targetRanks: input.targetRanks,
        powerId: input.powerId,
        effectId: input.effectId,
        conditionInstanceIdPrefix: `encounter:${encounterId}:version:${current.version + 1}:split-affliction:${actorId}`,
        actorCharacter,
        targetCharacters: Object.fromEntries(targetEntries),
        powerAttackPenalty: input.powerAttackPenalty,
      });

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    if ("mode" in input && input.mode === "multiattack") {
      const targetIds = input.targetIds.map((targetId) => targetId.trim());
      if (
        targetIds.length < 2 ||
        targetIds.some((targetId) => !targetId || targetId === actorId) ||
        new Set(targetIds).size !== targetIds.length
      ) {
        throw new Error("os alvos da Aflição Multiataque são inválidos");
      }
      const [actorCharacter, targetEntries] = await Promise.all([
        this.loadEncounterCharacter(current, actorId).then((character) =>
          projectDynamicPowers(current.state, actorId, character),
        ),
        Promise.all(
          targetIds.map(
            async (targetId) =>
              [
                targetId,
                await this.loadEncounterCharacter(current, targetId),
              ] as const,
          ),
        ),
      ]);
      const result = executeCharacterAfflictionMultiattack(
        current.state,
        session,
        {
          actorId,
          targetIds,
          powerId: input.powerId,
          effectId: input.effectId,
          conditionInstanceIdPrefix: `encounter:${encounterId}:version:${current.version + 1}:multiattack-affliction:${actorId}`,
          actorCharacter,
          targetCharacters: Object.fromEntries(targetEntries),
          powerAttackPenalty: input.powerAttackPenalty,
        },
      );

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    const targetId = input.targetId.trim();
    if (!targetId || targetId === actorId) {
      throw new Error("o alvo da Aflição é inválido");
    }

    const [actorCharacter, targetCharacter] = await Promise.all([
      this.loadEncounterCharacter(current, actorId).then((character) =>
        projectDynamicPowers(current.state, actorId, character),
      ),
      this.loadEncounterCharacter(current, targetId),
    ]);
    const stance = readAttackTradeoffSubmission({
      attackTradeoff: "attackTradeoff" in input ? input.attackTradeoff : undefined,
      attackTradeoffVersion: "attackTradeoffVersion" in input ? input.attackTradeoffVersion : undefined,
    });
    if (stance.attackTradeoffVersion !== undefined && stance.attackTradeoffVersion !== current.version)
      throw new Error("O encontro mudou. Confirme a manobra novamente.");
    if (stance.attackTradeoff && input.mountedVehicleAssetId !== undefined)
      throw new Error("Manobra não disponível no ataque montado.");
    if (input.minionRoutineVersion !== undefined && input.minionRoutineVersion !== current.version)
      throw new Error("O encontro mudou. Confirme o ataque de rotina novamente.");
    if (input.expectedVersion !== undefined && this.readEncounter(encounterId)?.version !== input.expectedVersion) {
      throw new Error("A mesa mudou. Abra o menu do alvo de novo.");
    }
    const result = executeCharacterAfflictionAttack(current.state, session, {
      ...(input.minionRoutineVersion !== undefined ? { minionRoutine: true as const } : {}),
      actorId,
      targetId,
      powerId: input.powerId,
      effectId: input.effectId,
      attackTradeoff: stance.attackTradeoff,
      powerAttackPenalty: input.powerAttackPenalty,
      mountedVehicleAssetId: input.mountedVehicleAssetId,
      conditionInstanceIdPrefix: `encounter:${encounterId}:version:${current.version + 1}:affliction:${actorId}:${targetId}`,
      actorCharacter,
      targetCharacter,
    });

    const updated: EncounterDocument = {
      ...current,
      state: result.encounter,
      session: result.session,
      version: current.version + 1,
      updatedAt: new Date(),
    };
    this.commitEncounterMutation(encounterId, updated);
    persist();
    emit();
    return { encounter: clone(updated), summary: clone(result.summary) };
  }

  async listTeamDamageAttackOptions(
    encounterId: string,
  ): Promise<EncounterTeamDamageAttackOptions> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    const { actorId } = this.getCombatActor(current);
    const entries = await Promise.all(
      current.state.initiativeOrder.map(async (participantId) => {
        const participant = current.state.participants[participantId];
        if (
          !participant?.characterId ||
          !current.session?.participants[participantId]
        ) {
          return null;
        }
        return [
          participantId,
          projectEncounterPowerOptions(
            current.state,
            current.session,
            participantId,
            await this.loadEncounterCharacter(current, participantId),
          ),
        ] as const;
      }),
    );
    const characters = Object.fromEntries(
      entries.filter(
        (entry): entry is readonly [string, CharacterDocument] =>
          entry !== null,
      ),
    );
    const options = listCharacterTeamDamageOptions(current.state, characters);
    return { actorId, ...options };
  }

  async executeTeamDamageAttack(
    encounterId: string,
    input: ExecuteEncounterTeamDamageInput,
  ): Promise<EncounterTeamDamageAttackExecution> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    assertEncounterMutationAllowed(current.state);
    const { actorId, session } = this.getCombatActor(current);
    const targetId = input.targetId.trim();
    if (!targetId || targetId === actorId) {
      throw new Error("o alvo do Team Attack é inválido");
    }

    const targetCharacter = await this.loadEncounterCharacter(
      current,
      targetId,
    );
    const members = await Promise.all(
      input.members.map(async (member) => ({
        ...member,
        character: await this.loadEncounterCharacter(
          current,
          member.participantId,
        ),
      })),
    );
    const result = executeCharacterTeamDamageAttack(current.state, session, {
      targetId,
      targetCharacter,
      members,
    });

    const updated: EncounterDocument = {
      ...current,
      state: result.encounter,
      session: result.session,
      version: current.version + 1,
      updatedAt: new Date(),
    };
    this.commitEncounterMutation(encounterId, updated);
    persist();
    emit();
    return { encounter: clone(updated), summary: clone(result.summary) };
  }

  async listTeamWeakenAttackOptions(
    encounterId: string,
  ): Promise<EncounterTeamWeakenAttackOptions> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    const { actorId } = this.getCombatActor(current);
    const entries = await Promise.all(
      current.state.initiativeOrder.map(async (participantId) => {
        const participant = current.state.participants[participantId];
        if (
          !participant?.characterId ||
          !current.session?.participants[participantId]
        ) {
          return null;
        }
        return [
          participantId,
          projectEncounterPowerOptions(
            current.state,
            current.session,
            participantId,
            await this.loadEncounterCharacter(current, participantId),
          ),
        ] as const;
      }),
    );
    const characters = Object.fromEntries(
      entries.filter(
        (entry): entry is readonly [string, CharacterDocument] =>
          entry !== null,
      ),
    );
    const options = listCharacterTeamWeakenOptions(current.state, characters);
    return { actorId, ...options };
  }

  async executeTeamWeakenAttack(
    encounterId: string,
    input: ExecuteEncounterTeamWeakenInput,
  ): Promise<EncounterTeamWeakenAttackExecution> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    assertEncounterMutationAllowed(current.state);
    const { actorId, session } = this.getCombatActor(current);
    const targetId = input.targetId.trim();
    if (!targetId || targetId === actorId) {
      throw new Error("o alvo do Team Attack é inválido");
    }

    const targetCharacter = await this.loadEncounterCharacter(
      current,
      targetId,
    );
    const members = await Promise.all(
      input.members.map(async (member) => ({
        ...member,
        character: await this.loadEncounterCharacter(
          current,
          member.participantId,
        ),
      })),
    );
    const result = executeCharacterTeamWeakenAttack(current.state, session, {
      targetId,
      targetCharacter,
      members,
    });

    const updated: EncounterDocument = {
      ...current,
      state: result.encounter,
      session: result.session,
      version: current.version + 1,
      updatedAt: new Date(),
    };
    this.commitEncounterMutation(encounterId, updated);
    persist();
    emit();
    return { encounter: clone(updated), summary: clone(result.summary) };
  }

  async listTeamAfflictionAttackOptions(
    encounterId: string,
  ): Promise<EncounterTeamAfflictionAttackOptions> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    const { actorId } = this.getCombatActor(current);
    const entries = await Promise.all(
      current.state.initiativeOrder.map(async (participantId) => {
        const participant = current.state.participants[participantId];
        if (
          !participant?.characterId ||
          !current.session?.participants[participantId]
        ) {
          return null;
        }
        return [
          participantId,
          projectEncounterPowerOptions(
            current.state,
            current.session,
            participantId,
            await this.loadEncounterCharacter(current, participantId),
          ),
        ] as const;
      }),
    );
    const characters = Object.fromEntries(
      entries.filter(
        (entry): entry is readonly [string, CharacterDocument] =>
          entry !== null,
      ),
    );
    const options = listCharacterTeamAfflictionOptions(
      current.state,
      characters,
    );
    return { actorId, ...options };
  }

  async executeTeamAfflictionAttack(
    encounterId: string,
    input: ExecuteEncounterTeamAfflictionInput,
  ): Promise<EncounterTeamAfflictionAttackExecution> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    assertEncounterMutationAllowed(current.state);
    const { actorId, session } = this.getCombatActor(current);
    const targetId = input.targetId.trim();
    if (!targetId || targetId === actorId) {
      throw new Error("o alvo do Team Attack é inválido");
    }

    const targetCharacter = await this.loadEncounterCharacter(
      current,
      targetId,
    );
    const members = await Promise.all(
      input.members.map(async (member) => ({
        ...member,
        character: await this.loadEncounterCharacter(
          current,
          member.participantId,
        ),
      })),
    );
    const result = executeCharacterTeamAfflictionAttack(
      current.state,
      session,
      {
        targetId,
        conditionInstanceIdPrefix: `encounter:${encounterId}:version:${current.version + 1}:team-affliction:${actorId}:${targetId}`,
        targetCharacter,
        members,
      },
    );

    const updated: EncounterDocument = {
      ...current,
      state: result.encounter,
      session: result.session,
      version: current.version + 1,
      updatedAt: new Date(),
    };
    this.commitEncounterMutation(encounterId, updated);
    persist();
    emit();
    return { encounter: clone(updated), summary: clone(result.summary) };
  }

  async listWeakenAttackOptions(
    encounterId: string,
  ): Promise<EncounterWeakenAttackOptions> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    const { actorId, session } = this.getCombatActor(current);
    const actorCharacter = projectEncounterPowerOptions(
      current.state,
      current.session,
      actorId,
      await this.loadEncounterCharacter(current, actorId),
    );

    const targets = this.listCombatTargets(current, actorId);
    return {
      actorId,
      attacks: withDirectPowerTargets(
        listCharacterWeakenAttackOptions(actorCharacter), targets, current.state, session, actorId, actorCharacter,
      ),
      multiattacks: listCharacterWeakenMultiattackOptions(actorCharacter),
      splits: listCharacterWeakenSplitOptions(actorCharacter),
      targets,
      attackTradeoffCaps: getAttackTradeoffCaps(actorCharacter.advantages),
      maxPowerAttackPenalty: hasPowerAttackAdvantage(actorCharacter.advantages)
        ? 5
        : 2,
      activePowerAttackPenalty:
        current.state.participants[actorId]?.powerAttackManeuver?.penalty,
    };
  }

  async executeWeakenAttack(
    encounterId: string,
    input: ExecuteEncounterWeakenInput,
  ): Promise<EncounterWeakenAttackExecution> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    if ("expectedVersion" in input && input.expectedVersion !== undefined && input.expectedVersion !== current.version) {
      throw new Error("A mesa mudou. Abra o menu do alvo de novo.");
    }
    assertEncounterMutationAllowed(current.state);
    const { actorId, session } = this.getCombatActor(current);

    if (input.mode === "multiattack" || input.mode === "split") {
      const targetIds = input.targetIds.map((targetId) => targetId.trim());
      if (
        targetIds.length < 2 ||
        targetIds.some((targetId) => !targetId || targetId === actorId) ||
        new Set(targetIds).size !== targetIds.length
      ) {
        throw new Error("os alvos múltiplos do Enfraquecer são inválidos");
      }
      const [actorCharacter, targetEntries] = await Promise.all([
        this.loadEncounterCharacter(current, actorId).then((character) =>
          projectDynamicPowers(current.state, actorId, character),
        ),
        Promise.all(
          targetIds.map(
            async (targetId) =>
              [
                targetId,
                await this.loadEncounterCharacter(current, targetId),
              ] as const,
          ),
        ),
      ]);
      const targetCharacters = Object.fromEntries(targetEntries);
      if (this.readEncounter(encounterId) !== current) throw new Error("O encontro mudou antes do ataque.");
      const result =
        input.mode === "multiattack"
          ? executeCharacterWeakenMultiattack(current.state, session, {
              actorId,
              maintenanceOccurrenceId: `version:${current.version + 1}`,
              targetIds,
              powerId: input.powerId,
              effectId: input.effectId,
              powerAttackPenalty: input.powerAttackPenalty,
              actorCharacter,
              targetCharacters,
            })
          : executeCharacterWeakenSplit(current.state, session, {
              actorId,
              maintenanceOccurrenceId: `version:${current.version + 1}`,
              targetIds,
              targetRanks: input.targetRanks,
              powerId: input.powerId,
              effectId: input.effectId,
              powerAttackPenalty: input.powerAttackPenalty,
              actorCharacter,
              targetCharacters,
            });

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated), summary: clone(result.summary) };
    }

    const targetId = input.targetId.trim();
    if (!targetId || targetId === actorId) {
      throw new Error("o alvo do Enfraquecer é inválido");
    }

    const [actorCharacter, targetCharacter] = await Promise.all([
      this.loadEncounterCharacter(current, actorId).then((character) =>
        projectDynamicPowers(current.state, actorId, character),
      ),
      this.loadEncounterCharacter(current, targetId),
    ]);
    const stance = readAttackTradeoffSubmission({
      attackTradeoff: "attackTradeoff" in input ? input.attackTradeoff : undefined,
      attackTradeoffVersion: "attackTradeoffVersion" in input ? input.attackTradeoffVersion : undefined,
    });
    if (stance.attackTradeoffVersion !== undefined && stance.attackTradeoffVersion !== current.version)
      throw new Error("O encontro mudou. Confirme a manobra novamente.");
    if (input.minionRoutineVersion !== undefined && input.minionRoutineVersion !== current.version)
      throw new Error("O encontro mudou. Confirme o ataque de rotina novamente.");
    if (input.expectedVersion !== undefined && this.readEncounter(encounterId)?.version !== input.expectedVersion) {
      throw new Error("A mesa mudou. Abra o menu do alvo de novo.");
    }
    const result = executeCharacterWeakenAttack(current.state, session, {
      ...(input.minionRoutineVersion !== undefined ? { minionRoutine: true as const } : {}),
      actorId,
      targetId,
      powerId: input.powerId,
      effectId: input.effectId,
      attackTradeoff: stance.attackTradeoff,
      powerAttackPenalty: input.powerAttackPenalty,
      actorCharacter,
      targetCharacter,
    });

    const updated: EncounterDocument = {
      ...current,
      state: result.encounter,
      session: result.session,
      version: current.version + 1,
      updatedAt: new Date(),
    };
    this.commitEncounterMutation(encounterId, updated);
    persist();
    emit();
    return { encounter: clone(updated), summary: clone(result.summary) };
  }

  async listAvailableCharacters(
    userId: string,
  ): Promise<EncounterCharacterOption[]> {
    if (!this.isAdministrator && userId !== this.userId) {
      throw new Error(
        "somente um administrador pode consultar fichas do encontro",
      );
    }
    if (!userId.trim()) {
      throw new Error("usuário do participante é obrigatório");
    }

    const repository = new LocalCharacterRepository(userId);
    const [characters, folders] = await Promise.all([
      repository.listCharacters(),
      repository.listFolders(),
    ]);
    const eligibleCharacters = characters.filter((character) =>
      this.canUseCharacter(userId, character, folders),
    );
    const campaignRepository = new LocalCampaignRepository(this.userId);
    const npcCampaigns =
      userId === this.userId ? await campaignRepository.listCampaigns() : [];
    const options = await Promise.all(
      eligibleCharacters.map(async (character) => ({
        id: character.id,
        userId,
        label: getEncounterCharacterLabel(character),
        ...(character.identity.profileImage ? { portrait: character.identity.profileImage } : {}),
        ...(npcCampaigns.length === 0
          ? {}
          : {
              npcCampaigns: getCampaignNpcOptions(
                npcCampaigns,
                this.userId,
                userId,
                character.id,
              ),
            }),
        vehicles: [
          ...getEncounterVehicleOptions(character),
          ...(await campaignRepository.listEncounterVehicleOptions(
            userId,
            character.id,
          )),
        ],
      })),
    );
    return options.sort((left, right) =>
      left.label.localeCompare(right.label, "pt-BR"),
    );
  }

  onAvailableEncounters(
    callback: (encounters: EncounterDocument[]) => void,
    _onError?: (error: Error) => void,
  ): EncounterUnsubscribe {
    const listener: EncounterListener = {
      userId: this.userId,
      isAdministrator: this.isAdministrator,
      callback,
    };
    listeners.add(listener);
    queueMicrotask(() => {
      if (listeners.has(listener)) emit();
    });
    return () => listeners.delete(listener);
  }

  async applyEvent(
    encounterId: string,
    event: EncounterEventCommand,
  ): Promise<EncounterDocument> {
    const result = await this.applyEventWithResult(encounterId, event);
    return result.check === undefined
      ? result.encounter
      : { ...result.encounter, standUpCheck: result.check };
  }

  private async applyEventWithResult(
    encounterId: string,
    event: EncounterEventCommand,
  ): Promise<EncounterStandUpExecution> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    if ((isEncounterConstructCommand(event) || event.type === "repair-construct") &&
        event.expectedVersion !== current.version)
      throw new Error("A Mesa mudou. Confira o Construct antes de repetir a ação.");
    assertEncounterMutationAllowed(current.state);

    const canReferee = canManageEncounter(current, this.userId, this.isAdministrator);
    if (current.tabletop && event.type === "add-participant")
      throw new Error("Adicione a ficha pelo painel da mesa.");
    if (current.tabletop && event.type === "start-encounter" &&
        !Object.values(current.state.participants).some((entry) => entry.kind !== "object"))
      throw new Error("Adicione ao menos uma ficha à mesa antes de iniciar.");
    assertTabletopEncounterActorAuthorized({
      tabletop: current.tabletop,
      actorId: this.userId,
      isAdministrator: canReferee,
      adminId: current.adminId,
      participantUserIds: current.participantUserIds,
      state: current.state,
      event,
    });
    if ((event.type === "advance-turn" || event.type === "delay-turn") && current.session &&
        current.state.activeParticipantId &&
        getImposedActionConditions(current.session, current.state.activeParticipantId).length > 0 &&
        !canReferee)
      throw new Error("Somente o mestre pode encerrar o turno sob controle.");

    if (event.type === "manage-device-protection-loan") {
      if (!current.tabletop || !canReferee) throw new Error("Só o mestre pode adjudicar empréstimos na mesa.");
      if (current.status !== "active" || !current.session || current.version !== event.expectedVersion)
        throw new Error("A mesa mudou. Confira o Device novamente.");
      const command = parseDeviceProtectionLoanCommand(event);
      const readSheet = async (id: string) => {
        const row = Object.hasOwn(current.state.participants, id) ? current.state.participants[id] : undefined;
        const owner = row && getEncounterParticipantUserId(row);
        if (!row?.characterId || !row.position || !owner || row.npcCampaignId) throw new Error("Ficha indisponível.");
        const [sheet, folders] = await Promise.all([
          this.loadEncounterCharacter(current, id), new LocalCharacterRepository(owner).listFolders(),
        ]);
        if (!this.canUseCharacter(owner, sheet, folders)) throw new Error("Ficha indisponível.");
        return sheet;
      };
      const session = command.operation === "lend"
        ? lendCertifiedDeviceProtection(current.session, command, ...await Promise.all([
          readSheet(command.participantId), readSheet(command.borrowerId),
        ] as const))
        : applyDeviceProtectionLoan(current.session, command);
      if (this.readEncounter(encounterId)?.version !== event.expectedVersion) throw new Error("A mesa mudou. Confira o Device novamente.");
      if (session === current.session) return { encounter: clone(current) };
      const updated = { ...current, session, version: current.version + 1, updatedAt: new Date() };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "attempt-equipment-repair") {
      if (!canReferee) throw new Error("Só o mestre pode adjudicar reparos de equipamento.");
      if (current.status !== "active" || !current.session || current.version !== event.expectedVersion)
        throw new Error("O encontro mudou. Confira o equipamento novamente.");
      const participant = Object.hasOwn(current.state.participants, event.participantId)
        ? current.state.participants[event.participantId] : undefined;
      if (!participant?.characterId || participant.npcCampaignId)
        throw new Error("Ficha do personagem não está vinculada.");
      const owner = getEncounterParticipantUserId(participant);
      const [sheet, folders] = await Promise.all([
        this.loadEncounterCharacter(current, event.participantId),
        new LocalCharacterRepository(owner).listFolders(),
      ]);
      if (!this.canUseCharacter(owner, sheet, folders)) throw new Error("Ficha indisponível.");
      const resolved = attemptEquipmentRepair(current.state, current.session, sheet, event,
        () => Math.floor(Math.random() * 20) + 1);
      const latest = this.readEncounter(encounterId);
      if (latest?.version !== event.expectedVersion) throw new Error("O encontro mudou. Confira o equipamento novamente.");
      const updated = { ...current, state: resolved.encounter, session: resolved.session,
        version: current.version + 1, updatedAt: new Date() };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: { ...clone(updated), equipmentRepairAttempt: resolved.summary } };
    }

    if (event.type === "advance-immortality-scene-clock" || event.type === "clear-immortality-limitation") {
      if (current.tabletop ? !canReferee : current.adminId !== this.userId)
        throw new Error("Somente o mestre deste encontro pode adjudicar a Imortalidade.");
      const command = parseImmortalityTimelineCommand(event);
      if (current.status !== "active" || !current.session || current.version !== command.expectedVersion)
        throw new Error("O encontro mudou. Confirme a Imortalidade novamente.");
      const updated = { ...current, version: current.version + 1, updatedAt: new Date() };
      this.commitEncounterMutation(encounterId, updated, getImmortalityTimelineChange(command));
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "confirm-imposed-scene-action" || event.type === "manage-scene-transformation") {
      if (!canReferee)
        throw new Error("Somente o mestre deste encontro pode adjudicar a condição.");
      if (current.status !== "active" || !current.session || current.version !== event.expectedVersion)
        throw new Error("A condição ou a versão do encontro mudou.");
      const state = executeSceneAgency(current.state, current.session, current.version, event, this.userId);
      const updated = { ...current, state, version: current.version + 1, updatedAt: new Date() };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "slam-attack" || event.type === "finishing-attack") {
      assertEncounterEventAuthorized({ actorId: this.userId, isAdministrator: canReferee,
        adminId: current.adminId, participantUserIds: current.participantUserIds, state: current.state, event });
      if (current.status !== "active" || !current.session || current.version !== event.expectedVersion)
        throw new Error("O encontro mudou. Confira o ataque novamente.");
      const [actor, target] = await Promise.all([
        this.loadEncounterCharacter(current, event.participantId), this.loadEncounterCharacter(current, event.targetId),
      ]);
      if (this.readEncounter(encounterId) !== current) throw new Error("A versão do encontro mudou.");
      const roll = () => Math.floor(Math.random() * 20) + 1;
      const result = event.type === "slam-attack"
        ? executeSlamAttack(current.state, current.session, current.version, event, actor, target, roll)
        : executeFinishingAttack(current.state, current.session, current.version, event, actor, target, roll);
      const resolved = reconcileSustainedEncounterEffects(result.encounter, result.session);
      const updated = { ...current, state: resolved.encounter, session: resolved.session,
        version: current.version + 1, updatedAt: new Date() };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "recover-in-conflict") {
      assertEncounterEventAuthorized({ actorId: this.userId, isAdministrator: canReferee,
        adminId: current.adminId, participantUserIds: current.participantUserIds, state: current.state, event });
      if (current.status !== "active" || !current.session || current.version !== event.expectedVersion)
        throw new Error("O encontro mudou. Confira Recuperar novamente.");
      const sheet = event.choice === "resistance" ? await this.loadEncounterCharacter(current, event.participantId) : undefined;
      if (this.readEncounter(encounterId) !== current) throw new Error("A versão do encontro mudou.");
      const result = executeEncounterRecover(current.state, current.session, current.version, event, sheet);
      const updated = { ...current, state: result.encounter, session: result.session,
        version: current.version + 1, updatedAt: new Date() };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "roll-wake-hearing") {
      if (!canReferee) throw new Error("Só o mestre pode testar o despertar.");
      if (!current.session || current.status !== "active" || current.version !== event.expectedVersion)
        throw new Error("A cena mudou. Confira o som novamente.");
      const linked = await this.loadEncounterCharacter(current, event.participantId);
      if (this.readEncounter(encounterId) !== current)
        throw new Error("A cena mudou. Confira o som novamente.");
      const latest = new LocalCharacterRepository(linked.userId).readCharacterSnapshot(linked.id);
      if (!latest) throw new Error("A ficha vinculada não está disponível.");
      const result = rollWakeHearing(current.state, current.session, event, latest, () => Math.floor(Math.random() * 20) + 1);
      const updated = { ...current, state: { ...current.state, lastWakeHearing: result.receipt },
        session: result.session, version: current.version + 1, updatedAt: new Date() };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "wake-sleeper") {
      if (!canReferee)
        throw new Error("Só o mestre deste encontro pode confirmar o despertar.");
      if (current.status !== "active" || !current.session || current.version !== event.expectedVersion)
        throw new Error("O encontro mudou. Recarregue antes de confirmar o despertar.");
      const session = executeWakeSleeper(current.state, current.session, event);
      const updated = { ...current, session, version: current.version + 1, updatedAt: new Date() };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "manage-affliction-concentration" || event.type === "manage-weaken-concentration" || event.type === "manage-nullify-concentration") {
      if (current.status !== "active" || !current.session)
        throw new Error("Este encontro não possui estado de combate ativo.");
      if (activeConcentrationMutations.has(encounterId))
        throw new Error("Já existe uma ação de concentração em andamento no encontro.");
      activeConcentrationMutations.add(encounterId);
      try {
        const concentrationInput = {
          state: current.state,
          session: current.session,
          userId: this.userId,
          adminId: current.adminId,
          isAdministrator: canReferee,
          roller: () => Math.floor(Math.random() * 20) + 1,
          loadTargetCharacter: (participantId: string) => this.loadEncounterCharacter(current, participantId),
          beforeRolling: () => {
            if (this.readEncounter(encounterId) !== current)
              throw new Error("A versão do encontro mudou durante a concentração.");
          },
        };
        const result = event.type === "manage-nullify-concentration"
          ? manageNullifyConcentration({ ...concentrationInput, event })
          : event.type === "manage-weaken-concentration"
            ? await manageWeakenConcentration({ ...concentrationInput, event })
            : await manageAfflictionConcentration({ ...concentrationInput, event });
        if (this.readEncounter(encounterId) !== current) {
          throw new Error("A versão do encontro mudou durante a concentração.");
        }
        if (result.state === current.state && result.session === current.session)
          return { encounter: clone(current) };
        const updated = {
          ...current,
          ...result,
          version: current.version + 1,
          updatedAt: new Date(),
        };
        this.commitEncounterMutation(encounterId, updated);
        persist();
        emit();
        return { encounter: clone(updated) };
      } finally {
        activeConcentrationMutations.delete(encounterId);
      }
    }

    if (isContextualAdvantageCommand(event)) {
      if (current.tabletop ? !canReferee : current.adminId !== this.userId)
        throw new Error("Somente o mestre pode adjudicar esta vantagem.");
      if (current.status !== "active" || !current.session || current.version !== event.expectedVersion)
        throw new Error("A versão ou sessão do encontro mudou.");
      const relatedIds = getContextualAdvantageRelatedParticipants(event, current.state, current.session);
      const load = (id: string) => this.loadEncounterCharacter(current, id);
      const [actor, ...relatedSheets] = await Promise.all([load(event.participantId), ...relatedIds.map(load)]);
      const related = new Map(relatedIds.map((id, index) => [id, relatedSheets[index]]));
      if (this.readEncounter(encounterId)?.version !== current.version)
        throw new Error("A versão do encontro mudou.");
      const resolved = executeContextualAdvantage({
        encounter: current.state, session: current.session, event, actor, related, gmId: this.userId,
        roll: () => Math.floor(Math.random() * 20) + 1,
      });
      const updated = { ...current, state: resolved.encounter, session: resolved.session,
        version: current.version + 1, updatedAt: new Date() };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "treatment-revive") {
      if (current.tabletop ? !canReferee : current.adminId !== this.userId)
        throw new Error("Somente o mestre pode adjudicar Reviver.");
      if (current.status !== "active" || !current.session || current.version !== event.expectedVersion)
        throw new Error("A versão ou sessão do encontro mudou.");
      const sheet = await this.loadEncounterCharacter(current, event.participantId);
      if (this.readEncounter(encounterId)?.version !== current.version)
        throw new Error("A versão do encontro mudou.");
      const resolved = executeTreatmentRevive(current.state, current.session, event, sheet,
        () => Math.floor(Math.random() * 20) + 1);
      const updated = {...current, state: resolved.encounter, session: resolved.session,
        version: current.version + 1, updatedAt: new Date()};
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return {encounter: clone(updated)};
    }

    if (event.type === "disarm-unarmed" || event.type === "disarm-weapon" || event.type === "counter-disarm") {
      assertEncounterEventAuthorized({
        tabletop: current.tabletop, actorId: this.userId, isAdministrator: canReferee,
        adminId: current.adminId, participantUserIds: current.participantUserIds,
        state: current.state, event,
      });
      if (
        current.status !== "active" ||
        !current.session ||
        current.version !== event.expectedVersion
      ) {
        throw new Error("A versão ou a sessão do encontro mudou.");
      }
      const { actor, holder } = getUnarmedDisarmTarget(current.state, event);
      const [actorSheet, holderSheet] = await Promise.all([
        this.loadEncounterCharacter(current, actor.id),
        this.loadEncounterCharacter(current, holder.id),
      ]);
      if (this.readEncounter(encounterId)?.version !== current.version) {
        throw new Error("A versão do encontro mudou.");
      }
      const resolved = executeUnarmedDisarm(
        current.state,
        current.session,
        event,
        actorSheet,
        holderSheet,
        () => Math.floor(Math.random() * 20) + 1,
      );
      const updated = {
        ...current,
        state: resolved.encounter,
        session: resolved.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (isEncounterConstructCommand(event)) {
      if (current.status !== "active")
        throw new Error("O encontro não está ativo.");
      const state = executeEncounterConstructCommand({
        state: current.state,
        session: current.session,
        gmUserId: current.adminId,
        actorUserId: this.userId,
        isAdministrator: canReferee,
        participantUserIds: current.participantUserIds,
        event,
      });
      const updated = {
        ...current,
        state,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }
    const actorId = this.userId;
    assertEncounterEventAuthorized({
      tabletop: current.tabletop,
      actorId,
      isAdministrator: canReferee,
      adminId: current.adminId,
      participantUserIds: current.participantUserIds,
      state: current.state,
      event,
    });

    if (event.type === "aid-maneuver" || event.type === "trip-maneuver" || event.type === "scene-object-attack" || event.type === "weapon-defense-reaction" || event.type === "redirect-attack" || event.type === "takedown-attack") {
      if (current.status !== "active" || !current.session || current.version !== event.expectedVersion)
        throw new Error("O encontro mudou. Recarregue antes da manobra.");
      const window = event.type === "weapon-defense-reaction"
        ? getDefendedWeaponWindow(current.state, event.defenderId, event.expectedVersion)
        : undefined;
      if (event.type === "weapon-defense-reaction" && !window)
        throw new Error("A defesa recente não pertence a esta reação.");
      const [actorId, targetId] = event.type === "weapon-defense-reaction"
        ? [event.defenderId, window!.attackerId]
        : event.type === "redirect-attack"
          ? [event.tricksterId, event.targetId]
          : event.type === "takedown-attack"
            ? [event.actorId, event.targetId]
            : [event.participantId, event.targetId];
      const [actor, target, eligibleIds] = await Promise.all([
        this.loadEncounterCharacter(current, actorId),
        this.loadEncounterCharacter(current, targetId),
        event.type === "scene-object-attack" || event.type === "redirect-attack" || event.type === "takedown-attack"
          ? resolveConfiguredInterposerIds(current.state, targetId, (id) =>
            this.loadEncounterCharacter(current, id).catch(() => undefined))
          : [],
      ]);
      const interpose = { id: String(current.version + 1), eligibleIds };
      if (this.readEncounter(encounterId) !== current)
        throw new Error("A versão do encontro mudou.");
      const roll = () => Math.floor(Math.random() * 20) + 1;
      const resolved = event.type === "aid-maneuver"
        ? executeEncounterAid(current.state, current.session, event, actor, roll)
        : event.type === "trip-maneuver"
        ? executeTripManeuver(current.state, current.session, event, actor, target, roll,
          { automaticDefense: current.tabletop && !canReferee })
        : event.type === "scene-object-attack"
          ? executeSceneObjectAttack(current.state, current.session, event, actor, target, roll, interpose)
          : event.type === "weapon-defense-reaction"
            ? executeDefenseWeaponReaction(current.state, current.session, event, actor, target, roll)
            : event.type === "redirect-attack"
            ? executeRedirectAttack(current.state, current.session, event, actor, target, roll, interpose)
            : executeTakedown(current.state, current.session, event, actor, target, roll, interpose);
      const updated = {
        ...current,
        state: resolved.encounter,
        session: resolved.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "draw-session-weapon" || event.type === "switch-alternate-equipment" || event.type === "move-by-action" || event.type === "terrain-movement" || event.type === "basic-move-object" || isSustainedObjectAction(event)) {
      if (current.status !== "active" || !current.session || current.version !== event.expectedVersion)
        throw new Error(event.type === "draw-session-weapon"
          ? "O encontro mudou. Recarregue antes de sacar a arma."
          : event.type === "switch-alternate-equipment"
            ? "O encontro mudou. Recarregue antes de trocar o equipamento."
            : "O encontro mudou. Recarregue antes de mover.");
      const character = await this.loadEncounterCharacter(current, event.participantId);
      if (this.readEncounter(encounterId) !== current)
        throw new Error("A versão do encontro mudou.");
      const resolved = event.type === "draw-session-weapon"
        ? executeDrawSessionWeapon(current.state, current.session, event, character)
        : event.type === "switch-alternate-equipment"
          ? executeSwitchAlternateEquipment(current.state, current.session, event, character)
          : isSustainedObjectAction(event)
          ? executeSustainedObjectAction(current.state, current.session, current.version, event, character)
          : { encounter: event.type === "terrain-movement"
          ? executeTerrainMovement(current.state, current.session, current.version, event, character)
          : event.type === "basic-move-object"
            ? executeBasicMoveObject(current.state, current.session, current.version, event, character)
            : executeMoveByAction(current.state, current.session, event, character), session: current.session };
      if (resolved.encounter === current.state && resolved.session === current.session)
        return { encounter: clone(current) };
      const updated = {
        ...current,
        state: resolved.encounter,
        session: resolved.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "set-extra-effort-fatigue-recovery") {
      if (current.status !== "active" || current.version !== event.expectedVersion || !current.session) {
        throw new Error("O encontro mudou. Recarregue e tente novamente.");
      }
      const result = applySessionEvent(current.session, event);
      if (!result.changed) return { encounter: clone(current) };
      const updated = {
        ...current, session: result.state, version: current.version + 1, updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (
      (event.type === "set-direct-attack-visibility" || event.type === "begin-defend" || event.type === "begin-aim" || event.type === "maintain-aim") &&
      (current.status !== "active" ||
        !current.session ||
        event.expectedVersion !== current.version)
    )
      throw new Error(event.type === "set-direct-attack-visibility" ? "O encontro mudou. Confirme a circunstância novamente." : event.type === "begin-defend" ? "O encontro mudou. Confirme Defender novamente." : "O encontro mudou. Recarregue e tente mirar novamente.");

    if (event.type === "ready-maneuver") {
      const { type: _type, ...fields } = event;
      const input = parseReadyInput(fields);
      if (current.status !== "active" || !current.session || input.expectedVersion !== current.version)
        throw new Error("O encontro mudou. Recarregue antes de preparar.");
      const character =
        getReadyMovementDestination(current.state, input) &&
        current.state.participants[input.actorId]?.characterId
          ? await this.loadEncounterCharacter(current, input.actorId)
          : undefined;
      if (this.readEncounter(encounterId)?.version !== current.version)
        throw new Error("A versão do encontro mudou.");
      const state = executeReadyCommand(current.state, current.session, input, character);
      const updated = { ...current, state, version: current.version + 1, updatedAt: new Date() };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "grab-maneuver") {
      const { type: _type, ...fields } = event;
      const input = parseGrabInput(fields);
      if (
        current.status !== "active" ||
        !current.session ||
        input.expectedVersion !== current.version
      ) throw new Error("O encontro mudou. Recarregue antes de repetir a manobra.");
      const targetId = getGrabCommandTargetId(current.state, input);
      const [actor, target] = await Promise.all([
        this.loadEncounterCharacter(current, input.actorId),
        targetId === undefined
          ? undefined
          : this.loadEncounterCharacter(current, targetId),
      ]);
      if (this.readEncounter(encounterId)?.version !== current.version)
        throw new Error("A versão do encontro mudou.");
      const resolvedCommand = resolveGrabCommandState(
        current.state, current.session, input, actor, target,
        () => Math.floor(Math.random() * 20) + 1,
      );
      const updated = {
        ...current,
        ...resolvedCommand,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "feint") {
      if (
        current.status !== "active" ||
        !current.session ||
        event.expectedVersion !== current.version
      )
        throw new Error("O encontro mudou. Recarregue antes de fintar.");
      const [actor, target] = await Promise.all([
        this.loadEncounterCharacter(current, event.actorId),
        this.loadEncounterCharacter(current, event.targetId),
      ]);
      if (this.readEncounter(encounterId)?.version !== current.version)
        throw new Error("A versão do encontro mudou.");
      const resolved = executeFeint(
        current.state,
        current.session,
        event,
        actor,
        target,
        () => Math.floor(Math.random() * 20) + 1,
      );
      const updated = {
        ...current,
        state: { ...resolved.encounter, lastFeint: resolved.summary },
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "extra-effort-affliction-resistance") {
      if (
        current.status !== "active" ||
        current.version !== event.expectedVersion ||
        current.session === undefined
      ) {
        throw new Error(
          "O encontro mudou ou não tem estado de combate. Recarregue e tente novamente.",
        );
      }
      const character = await this.loadEncounterCharacter(
        current,
        event.participantId,
      );
      if (this.readEncounter(encounterId) !== current) {
        throw new Error(
          "O encontro mudou enquanto a ficha era carregada. Recarregue e tente novamente.",
        );
      }
      const result = executeExtraEffortAfflictionResistance(
        current.state,
        current.session,
        event,
        character,
      );
      const updated = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "teleport") {
      if (
        current.status !== "active" ||
        event.expectedVersion !== current.version
      )
        throw new Error("O encontro mudou; confira o destino novamente.");
      const character = await this.loadEncounterCharacter(
        current,
        event.participantId,
      );
      if (this.readEncounter(encounterId)?.version !== current.version)
        throw new Error("O encontro mudou; confira o destino novamente.");
      const teleported = resolveCharacterTeleport(
        current.state,
        current.session,
        event,
        character,
      );
      const updated = {
        ...current,
        state: teleported.encounter,
        session: teleported.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "leap") {
      if (
        current.status !== "active" ||
        event.expectedVersion !== current.version
      )
        throw new Error("O encontro mudou; confira o trajeto novamente.");
      const character = await this.loadEncounterCharacter(
        current,
        event.participantId,
      );
      if (this.readEncounter(encounterId)?.version !== current.version)
        throw new Error("O encontro mudou; confira o trajeto novamente.");
      const state = executeCharacterLeap(
        current.state,
        current.session,
        event,
        character,
      );
      const updated = {
        ...current,
        state,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "approve-second-chance-focus") {
      if (!canManageEncounter(current, this.userId, this.isAdministrator))
        throw new Error("Somente o mestre pode aprovar Segunda Chance.");
      if (current.status !== "active" || current.version !== event.expectedVersion)
        throw new Error("O encontro mudou. Confira a aprovação novamente.");
      const sheet = await this.loadEncounterCharacter(current, event.participantId);
      if (this.readEncounter(encounterId) !== current) throw new Error("O encontro mudou.");
      const state = setEncounterSecondChanceApproval(current.state, event.participantId, sheet, event.focus, event.approved);
      if (state === current.state) return { encounter: clone(current) };
      const updated = { ...current, state, version: current.version + 1, updatedAt: new Date() };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "manage-scene-summon")
      throw new Error("Invocar usa um modelo verificado da campanha no modo online.");

    if (event.type === "manage-scene-variable") {
      if (!canManageEncounter(current, this.userId, this.isAdministrator))
        throw new Error("Somente o mestre deste encontro pode aprovar Variável.");
      if (!current.session || current.status !== "active" || current.version !== event.expectedVersion)
        throw new Error("O encontro mudou. Confira Variável novamente.");
      const sheet = await this.loadEncounterCharacter(current, event.participantId);
      if (this.readEncounter(encounterId) !== current) throw new Error("O encontro mudou.");
      const result = executeSceneVariable(current.state, current.session, current.version, event, sheet);
      if (result.encounter === current.state && result.session === current.session) return { encounter: clone(current) };
      const updated = { ...current, state: result.encounter, session: result.session, version: current.version + 1, updatedAt: new Date() };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "manage-scene-environment") {
      const actor = Object.hasOwn(current.state.participants, event.participantId)
        ? current.state.participants[event.participantId] : undefined;
      if (!canManageEncounter(current, this.userId, this.isAdministrator) &&
          (!current.participantUserIds.includes(this.userId) || !actor || getEncounterParticipantUserId(actor) !== this.userId))
        throw new Error("Somente o titular ou o mestre vinculado pode gerenciar Ambiente.");
      if (!current.session || current.status !== "active" || current.version !== event.expectedVersion)
        throw new Error("O encontro mudou. Confira o poder novamente.");
      const sheet = await this.loadEncounterCharacter(current, event.participantId);
      if (this.readEncounter(encounterId) !== current) throw new Error("O encontro mudou.");
      const state = executeSceneEnvironment(current.state, current.session, current.version, event, sheet);
      if (state === current.state) return { encounter: clone(current) };
      const updated = { ...current, state, version: current.version + 1, updatedAt: new Date() };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "manage-personal-size" || event.type === "manage-enhanced-trait" || event.type === "manage-personal-form" || event.type === "prepare-deflect" || event.type === "bestow-hero-point") {
      if (!current.session || current.version !== event.expectedVersion || current.status !== "active")
        throw new Error("O encontro mudou. Confira o poder novamente.");
      const character = await this.loadEncounterCharacter(current, event.participantId);
      if (this.readEncounter(encounterId) !== current) throw new Error("O encontro mudou. Confira o poder novamente.");
      const result = event.type === "manage-personal-size"
        ? executePersonalSize(current.state, current.session, current.version, event, character)
        : event.type === "manage-enhanced-trait"
              ? executeEnhancedTrait(current.state, current.session, current.version, event, character)
              : event.type === "manage-personal-form"
                ? executePersonalForm(current.state, current.session, current.version, event, character)
                : event.type === "prepare-deflect"
                  ? executeDeflect(current.state, current.session, current.version, event, character)
                  : executeLuckBestow(current.state, current.session, current.version, event, character);
      if (result.session === current.session && result.encounter === current.state) return { encounter: clone(current) };
      const updated = { ...current, state: result.encounter, session: result.session, version: current.version + 1, updatedAt: new Date() };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "manage-movement-effect") {
      if (current.status !== "active" || !current.session)
        throw new Error("O encontro não tem uma sessão ativa persistida.");
      const result = manageMovementEffect(current.state, current.session, current.version, event);
      if (result.session === current.session && result.state === current.state) return { encounter: clone(current) };
      const updated = { ...current, ...result, version: current.version + 1, updatedAt: new Date() };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "manage-protection") {
      if (current.status !== "active" || !current.session)
        throw new Error("O encontro não tem uma sessão ativa persistida.");
      const session = executeProtectionCommand(
        current.session,
        current.state,
        event,
      );
      if (session === current.session) return { encounter: clone(current) };
      const updated = {
        ...current,
        session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    if (event.type === "resolve-vehicle-collision") {
      const updated = resolveEncounterVehicleCollision(current, event);
      if (updated !== current) {
        this.commitEncounterMutation(encounterId, updated);
        persist();
        emit();
      }
      return { encounter: clone(updated) };
    }

    if (event.type === "use-extra-effort-action") {
      const resolved = resolveEncounterExtraAction(
        current.state,
        current.session,
        event.participantId,
        event.round,
      );
      const updated = {
        ...current,
        state: resolved.encounter,
        session: resolved.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      this.commitEncounterMutation(encounterId, updated);
      persist();
      emit();
      return { encounter: clone(updated) };
    }

    const heroPointRecovery =
      event.type === "recover-hero-point"
        ? (() => {
            if (current.session === undefined) {
              throw new Error(
                "este encontro não possui estado de combate persistido",
              );
            }
            return executeHeroPointRecovery(current.session, {
              participantId: event.participantId,
              conditionInstanceId: event.conditionInstanceId,
            });
          })()
        : null;

    const seizeInitiativeExecution =
      event.type === "seize-initiative"
        ? (() => {
            if (current.session === undefined) {
              throw new Error(
                "este encontro não possui estado de combate persistido",
              );
            }
            return executeSeizeInitiative(current.state, current.session, {
              participantId: event.participantId,
            });
          })()
        : null;

    const postureExecution: ExecuteStandUpResult | null =
      event.type === "stand-up" || event.type === "drop-prone"
        ? (() => {
            if (current.session === undefined) {
              throw new Error(
                "este encontro não possui estado de combate persistido",
              );
            }
            if (event.type === "drop-prone") {
              return executeDropProne(
                current.state,
                current.session,
                event.participantId,
              );
            }
            const roll =
              event.method === "acrobatics"
                ? Math.floor(Math.random() * 20) + 1
                : undefined;
            return executeStandUp(
              current.state,
              current.session,
              {
                participantId: event.participantId,
                method: event.method,
              },
              roll === undefined ? undefined : () => roll,
            );
          })()
        : null;
    if (postureExecution?.check?.outcome === "failure") {
      return {
        encounter: clone(current),
        check: postureExecution.check,
      };
    }

    const vehicleDeployment =
      event.type === "deploy-alternate-vehicle"
        ? (() => {
            if (current.session === undefined) {
              throw new Error(
                "este encontro não possui estado de combate persistido",
              );
            }
            return executeAlternateVehicleDeployment(
              current.state,
              current.session,
              event,
            );
          })()
        : null;
    if ((event.type === "adjudicate-session-equipment" || event.type === "adjudicate-equipment-on-hand" ||
        event.type === "expire-scene-equipment") &&
        event.expectedVersion !== undefined && event.expectedVersion !== current.version)
      throw new Error("O encontro mudou. Confira o equipamento novamente.");
    if (event.type === "adjudicate-equipment-on-hand" && current.tabletop) {
      const actor = Object.hasOwn(current.state.participants, event.participantId)
        ? current.state.participants[event.participantId] : undefined;
      if (actor?.characterId && !actor.npcCampaignId) {
        const owner = getEncounterParticipantUserId(actor);
        const [sheet, folders] = await Promise.all([
          this.loadEncounterCharacter(current, event.participantId),
          new LocalCharacterRepository(owner).listFolders(),
        ]);
        if (!this.canUseCharacter(owner, sheet, folders)) throw new Error("Ficha indisponível.");
        if (this.readEncounter(encounterId)?.version !== event.expectedVersion)
          throw new Error("O encontro mudou. Confira o equipamento novamente.");
      }
    }
    const sessionEvent = isEncounterSessionEvent(event) ? event : null;
    const encounterEvent: EncounterEvent | null =
      sessionEvent === null &&
      vehicleDeployment === null &&
      heroPointRecovery === null &&
      seizeInitiativeExecution === null &&
      postureExecution === null
        ? (event as EncounterEvent)
        : null;
    const sourceSession =
      vehicleDeployment !== null
        ? vehicleDeployment.session
        : heroPointRecovery !== null
          ? heroPointRecovery.session
          : seizeInitiativeExecution !== null
            ? seizeInitiativeExecution.session
            : postureExecution !== null
              ? postureExecution.session
              : sessionEvent !== null
                ? (() => {
                    if (current.session === undefined) {
                      throw new Error(
                        "este encontro não possui estado de combate persistido",
                      );
                    }
                    return applySessionEvent(current.session, sessionEvent)
                      .state;
                  })()
                : undefined;

    if ((event.type === "adjudicate-equipment-on-hand" || event.type === "expire-scene-equipment") &&
        sourceSession === current.session) return { encounter: clone(current) };

    if (
      (event.type === "advance-turn" || event.type === "delay-turn") &&
      event.expectedVersion !== undefined &&
      event.expectedVersion !== current.version
    ) {
      throw new Error("O encontro mudou. Confirme o turno novamente.");
    }
    if (event.type === "advance-turn" && event.cloudReview !== undefined) {
      if (current.tabletop ? !canReferee : current.adminId !== this.userId)
        throw new Error("Só o mestre pode confirmar a geometria da Nuvem.");
      if (current.version !== event.cloudReview.expectedVersion || !current.session)
        throw new Error("O encontro mudou; confirme as alturas atuais novamente.");
    }
    if ((event.type === "set-position" || event.type === "set-vehicle-position") &&
        event.expectedVersion !== undefined && event.expectedVersion !== current.version)
      throw new Error("A mesa mudou. Selecione a peça novamente.");
    if (event.type === "set-position-lock" && event.expectedVersion !== current.version)
      throw new Error("A mesa mudou. Reabra o menu da peça.");
    if (event.type === "set-minion-category" && event.expectedVersion !== current.version)
      throw new Error("O encontro mudou antes da classificação.");

    if (event.type === "convert-action" && event.expectedVersion !== current.version)
      throw new Error("O encontro mudou. Confirme a troca de ação novamente.");
    const advanced =
      event.type === "advance-turn" && current.session !== undefined
        ? advanceEncounterTurn(current.state, current.session, { cloudReview: event.cloudReview })
        : undefined;
    if (event.type === "start-encounter" && (current.tabletop || event.awareness !== undefined || event.combatantIds !== undefined) && !canReferee)
      throw new Error("Só o mestre pode preparar o combate.");
    const started =
      event.type === "start-encounter"
        ? startEncounterStateWithInitiative(current.state, undefined, event.awareness, event.combatantIds)
        : undefined;
    if (started?.changed === false) return { encounter: clone(current) };
    const reducedState =
      vehicleDeployment !== null
        ? vehicleDeployment.encounter
        : seizeInitiativeExecution !== null
          ? seizeInitiativeExecution.encounter
          : postureExecution !== null
            ? postureExecution.encounter
            : heroPointRecovery !== null || sessionEvent !== null
              ? current.state
              : (advanced?.encounter ??
                started?.state ??
                applyEncounterEvent(
                  current.state,
                  encounterEvent!,
                  current.session,
                ).state);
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
            loadCharacter: async (participantId) => {
              const participant = current.state.participants[participantId];
              if (!participant?.characterId) return null;
              const ownerId = getEncounterParticipantUserId(participant);
              if (
                ownerId !== current.adminId &&
                !current.participantUserIds.includes(ownerId)
              ) return null;
              const sheet = await new LocalCharacterRepository(ownerId).getCharacter(
                participant.characterId,
              );
              return sheet?.id === participant.characterId && sheet.userId === ownerId
                ? sheet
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
    const objectSession = sessionUpdate.session ?? current.session;
    const reconciledObjects = objectSession === undefined
      ? undefined : reconcileSustainedEncounterEffects(stateBeforeObjectExpiry, objectSession);
    const nextState = reconciledObjects?.encounter ?? stateBeforeObjectExpiry;
    const settledTraits = reconciledObjects && rehydrateLocalTraitSources(nextState, reconciledObjects.session);
    const updated: EncounterDocument = {
      ...current,
      state: nextState,
      ...sessionUpdate,
      ...(settledTraits && settledTraits !== objectSession ? { session: settledTraits } : {}),
      version: current.version + 1,
      updatedAt: new Date(),
    };
    this.commitEncounterMutation(encounterId, updated);
    persist();
    emit();
    return {
      encounter: clone(updated),
      ...(postureExecution?.check === undefined
        ? {}
        : { check: postureExecution.check }),
    };
  }

  async listComplicationProposals(encounterId: string): Promise<ComplicationProposalInbox> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new ComplicationProposalError(404, "Encontro não encontrado.");
    assertProposalAccess(current, this.userId, false, this.isAdministrator);
    const canReview = current.tabletop ? this.isAdministrator : current.adminId === this.userId;
    const targets = await Promise.all(Object.keys(current.state.participants).map(async (id) => {
      const participant = getProposalParticipant(current, id, this.userId);
      if (!participant) return null;
      const character = await new LocalCharacterRepository(this.userId).getCharacter(participant.characterId!);
      if (!character || character.id !== participant.characterId || character.userId !== this.userId) return null;
      const target = proposalTarget(participant, character);
      return target.complications.length > 0 ? target : null;
    }));
    return clone({
      canReview,
      targets: targets.filter((target) => target !== null),
      proposals: (localProposals.get(encounterId) ?? []).filter((proposal) => canReview || proposal.proposerId === this.userId).slice().reverse(),
    });
  }

  async applyComplicationProposal(encounterId: string, command: ComplicationProposalCommand): Promise<ComplicationProposal> {
    const input = parseComplicationProposalCommand(command);
    const initial = this.readEncounter(encounterId);
    if (!initial) throw new ComplicationProposalError(404, "Encontro não encontrado.");
    assertProposalAccess(initial, this.userId, input.action === "review", this.isAdministrator);
    assertEncounterMutationAllowed(initial.state);
    if (input.action === "propose") {
      const target = getProposalParticipant(initial, input.participantId, this.userId);
      if (!target) throw new ComplicationProposalError(403, "Você só pode sugerir complicações para seu personagem.");
      const previous = (localProposals.get(encounterId) ?? []).find(({ id }) => id === input.id);
      if (previous) return clone(checkProposalReplay(previous, input, this.userId));
      const character = await this.loadEncounterCharacter(initial, input.participantId);

      const current = this.readEncounter(encounterId);
      if (!current) throw new ComplicationProposalError(404, "Encontro não encontrado.");
      assertProposalAccess(current, this.userId, false, this.isAdministrator);
      assertEncounterMutationAllowed(current.state);
      const participant = getProposalParticipant(current, input.participantId, this.userId);
      if (!participant || participant.characterId !== character.id) {
        throw new ComplicationProposalError(409, "A ficha vinculada ao encontro mudou.");
      }
      const list = localProposals.get(encounterId) ?? [];
      const existing = list.find(({ id }) => id === input.id);
      if (existing) return clone(checkProposalReplay(existing, input, this.userId));
      const created = makeComplicationProposal(input, this.userId, proposalTarget(participant, character), new Date().toISOString());
      localProposals.set(encounterId, [...list, created]);
      persist();
      return clone(created);
    }

    const list = localProposals.get(encounterId) ?? [];
    const existing = list.find(({ id }) => id === input.id);
    if (!existing) throw new ComplicationProposalError(404, "Sugestão não encontrada.");
    const now = new Date();
    const result = reviewComplicationProposal(initial, existing, input, this.userId, now.toISOString(), this.isAdministrator);
    if (!result.duplicate) {
      if (result.session !== initial.session) {
        this.commitEncounterMutation(encounterId, { ...initial, session: result.session, updatedAt: now, version: initial.version + 1 });
      }
      const latestProposals = localProposals.get(encounterId) ?? [];
      localProposals.set(encounterId, latestProposals.map((proposal) => proposal.id === input.id ? result.proposal : proposal));
      persist();
      if (result.session !== initial.session) emit();
    }
    return clone(result.proposal);
  }

  async listComplicationOptions(
    encounterId: string,
  ): Promise<EncounterComplicationOptions> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    this.assertComplicationAdministrator(current);
    if (current.status !== "active") {
      throw new Error("o encontro não está ativo");
    }
    if (!current.session) {
      throw new Error("este encontro não possui estado de combate persistido");
    }
    return { targets: clone(await this.getComplicationTargets(current)) };
  }

  async listFortuneOptions(encounterId: string, actorId: string): Promise<FortuneOptions> {
    const stored = this.readEncounter(encounterId);
    if (!stored?.session || stored.status !== "active" || !stored.state.started) throw new Error("O encontro ainda não está em andamento.");
    const isGm = canManageEncounter(stored, this.userId, this.isAdministrator);
    if (!canLoadFortuneOptions(stored.state, actorId, this.userId, isGm)) throw new Error("Vantagens da ficha não disponíveis.");
    const sheet = await this.loadEncounterCharacter(stored, actorId);
    return projectFortuneOptions(stored.state, stored.session, stored.version, actorId, sheet, isGm);
  }

  async applyFortuneCommand(encounterId: string, command: FortuneCommand): Promise<EncounterDocument> {
    const input = parseFortuneCommand(command);
    const stored = this.readEncounter(encounterId);
    if (!stored) throw new Error("Encontro não encontrado.");
    if (!canExecuteFortuneCommand(stored.state, input, this.userId, canManageEncounter(stored, this.userId, this.isAdministrator)))
      throw new Error("Somente o titular ou o mestre autorizado pode usar esta vantagem.");
    if (stored.status !== "active" || !stored.session || stored.version !== input.expectedVersion)
      throw new Error("O encontro mudou; recarregue antes de usar a vantagem.");
    assertEncounterMutationAllowed(stored.state);
    const sheet = input.type === "end-fortune-scene" ? undefined : await this.loadEncounterCharacter(stored, input.actorId);
    if (this.readEncounter(encounterId) !== stored) throw new Error("O encontro mudou; recarregue antes de usar a vantagem.");
    const result = applyFortuneCommand(stored.state, stored.session, input, sheet);
    const updated: EncounterDocument = {
      ...stored, state: result.encounter, session: result.session, version: stored.version + 1, updatedAt: new Date(),
    };
    this.commitEncounterMutation(encounterId, updated);
    persist();
    emit();
    return clone(updated);
  }

  async executeDemoralize(
    encounterId: string,
    input: DemoralizeInput,
  ): Promise<EncounterDocument> {
    const parsed = parseDemoralizeInput(input);
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("Encontro não encontrado.");
    const canReferee = canManageEncounter(current, this.userId, this.isAdministrator);
    if (!current.tabletop && !canReferee) {
      throw new Error(
        "Somente o administrador do encontro pode adjudicar desmoralização.",
      );
    }
    if (
      !current.session ||
      current.status !== "active" ||
      current.version !== parsed.expectedVersion
    ) {
      throw new Error("O encontro mudou; recarregue antes de desmoralizar.");
    }
    assertEncounterMutationAllowed(current.state);
    if (current.state.activeParticipantId !== parsed.actorId)
      throw new Error("O autor não está no turno.");
    assertTabletopDemoralizeAuthorized({
      tabletop: current.tabletop,
      actorId: this.userId,
      isAdministrator: canReferee,
      adminId: current.adminId,
      participantUserIds: current.participantUserIds,
      state: current.state,
    }, parsed);
    const [actor, target] = await Promise.all([
      this.loadEncounterCharacter(current, parsed.actorId),
      this.loadEncounterCharacter(current, parsed.targetId),
    ]);
    if (this.readEncounter(encounterId)?.version !== parsed.expectedVersion) {
      throw new Error("O encontro mudou; recarregue antes de desmoralizar.");
    }
    const result = executeDemoralize(
      current.state,
      current.session,
      parsed,
      actor,
      target,
      this.userId,
      () => Math.floor(Math.random() * 20) + 1,
    );
    const updated: EncounterDocument = {
      ...current,
      state: result.encounter,
      session: {
        ...result.session,
        demoralizeHistory: [
          ...(current.session.demoralizeHistory ?? []),
          result.occurrence,
        ],
      },
      version: current.version + 1,
      updatedAt: new Date(),
    };
    this.commitEncounterMutation(encounterId, updated);
    persist();
    emit();
    return clone(updated);
  }

  async executeComplication(
    encounterId: string,
    input: ExecuteEncounterComplicationInput,
  ): Promise<EncounterComplicationExecution> {
    const occurrenceId = input.occurrenceId.trim();
    const participantId = input.participantId.trim();
    const complicationId = input.complicationId.trim();
    const description = input.description.trim();
    if (!occurrenceId) throw new Error("o id da ocorrência é obrigatório");
    if (!participantId)
      throw new Error("o participante da complicação é obrigatório");
    if (!complicationId) throw new Error("a complicação é obrigatória");
    if (!description)
      throw new Error("a descrição da ocorrência é obrigatória");

    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    assertEncounterMutationAllowed(current.state);
    this.assertComplicationAdministrator(current);
    if (current.status !== "active") {
      throw new Error("o encontro não está ativo");
    }
    if (!current.session) {
      throw new Error("este encontro não possui estado de combate persistido");
    }

    const existing = current.session.complicationOccurrences?.find(
      (occurrence) => occurrence.id === occurrenceId,
    );
    if (existing !== undefined) {
      if (
        existing.sceneId !== encounterId ||
        existing.participantId !== participantId ||
        existing.complicationId !== complicationId ||
        existing.description !== description
      ) {
        throw new Error("complication occurrence id conflicts");
      }
      return {
        encounter: clone(current),
        occurrence: clone(existing),
        duplicate: true,
      };
    }

    const participant = current.state.participants[participantId];
    const sessionParticipant = current.session.participants[participantId];
    if (
      !participant?.characterId ||
      participant.kind === "object" ||
      participant.npcCampaignId
    ) {
      throw new Error(
        "o alvo da complicação deve ser um personagem de jogador",
      );
    }
    if (!sessionParticipant || sessionParticipant.kind === "object") {
      throw new Error("o alvo da complicação não possui estado de personagem");
    }
    const character = await this.loadEncounterCharacter(current, participantId);
    const complication = (character.identity.complications ?? []).find(
      (candidate) => candidate.id.trim() === complicationId,
    );
    if (!complication) {
      throw new Error("a complicação não foi encontrada na ficha vinculada");
    }
    if (!complication.name.trim() || !complication.description.trim()) {
      throw new Error("a definição da complicação vinculada é inválida");
    }

    const result = recordEncounterComplication(current.session, {
      sceneId: encounterId,
      occurrenceId,
      participantId,
      complicationId,
      complicationName: complication.name.trim(),
      complicationDescription: complication.description.trim(),
      description,
    });
    if (!result.changed) {
      return {
        encounter: clone(current),
        occurrence: clone(result.occurrence),
        duplicate: true,
      };
    }
    const award = grantEncounterHeroPoint(result.session, {
      occurrenceId,
      participantId,
      reason: description,
    });

    const updated: EncounterDocument = {
      ...current,
      session: award.session,
      version: current.version + 1,
      updatedAt: new Date(),
    };
    this.commitEncounterMutation(encounterId, updated);
    persist();
    emit();
    return {
      encounter: clone(updated),
      occurrence: clone(award.occurrence),
      duplicate: false,
    };
  }

  async executeHeroPointGrant(
    encounterId: string,
    input: ExecuteEncounterHeroPointGrantInput,
  ): Promise<EncounterHeroPointGrantExecution> {
    const occurrenceId = input.occurrenceId.trim();
    const participantId = input.participantId.trim();
    const reason = input.reason.trim();
    if (!occurrenceId) throw new Error("o id da ocorrência é obrigatório");
    if (!participantId)
      throw new Error("o participante da concessão é obrigatório");
    if (!reason) throw new Error("o motivo da concessão é obrigatório");
    if (input.source !== "act-of-heroism" && input.source !== "roleplaying") {
      throw new Error("a fonte da concessão é inválida");
    }

    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    assertEncounterMutationAllowed(current.state);
    this.assertComplicationAdministrator(current);
    if (current.status !== "active") {
      throw new Error("o encontro não está ativo");
    }
    if (!current.session) {
      throw new Error("este encontro não possui estado de combate persistido");
    }
    const participant = current.state.participants[participantId];
    const sessionParticipant = current.session.participants[participantId];
    if (
      !participant ||
      participant.kind === "object" ||
      participant.npcCampaignId
    ) {
      throw new Error("o alvo da concessão deve ser um personagem de jogador");
    }
    if (!sessionParticipant || sessionParticipant.kind === "object") {
      throw new Error("o alvo da concessão não possui estado de personagem");
    }

    const result = grantEncounterHeroPoint(current.session, {
      occurrenceId,
      participantId,
      reason,
      source: input.source,
    });
    if (!result.changed) {
      return {
        encounter: clone(current),
        grant: clone(result.occurrence),
        duplicate: true,
      };
    }

    const updated: EncounterDocument = {
      ...current,
      session: result.session,
      version: current.version + 1,
      updatedAt: new Date(),
    };
    this.commitEncounterMutation(encounterId, updated);
    persist();
    emit();
    return {
      encounter: clone(updated),
      grant: clone(result.occurrence),
      duplicate: false,
    };
  }

  async listNaturalDamageRecoveryOptions(
    encounterId: string,
  ): Promise<EncounterNaturalDamageRecoveryOptions> {
    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    this.assertNaturalDamageRecoveryAdministrator(current);
    if (current.status !== "active") {
      throw new Error("o encontro não está ativo");
    }
    if (!current.session) {
      throw new Error("este encontro não possui estado de combate persistido");
    }
    return { targets: clone(this.getNaturalDamageRecoveryTargets(current)) };
  }

  async executeNaturalDamageRecovery(
    encounterId: string,
    input: ExecuteEncounterNaturalDamageRecoveryInput,
  ): Promise<EncounterNaturalDamageRecoveryExecution> {
    const targetId = input.targetId.trim();
    const idempotencyKey = input.idempotencyKey.trim();
    if (!targetId) throw new Error("o alvo da recuperação é obrigatório");
    if (!idempotencyKey) {
      throw new Error("a chave de idempotência é obrigatória");
    }

    const current = this.readEncounter(encounterId);
    if (!current) throw new Error("encontro não encontrado");
    assertEncounterMutationAllowed(current.state);
    this.assertNaturalDamageRecoveryAdministrator(current);
    if (current.status !== "active") {
      throw new Error("o encontro não está ativo");
    }
    if (!current.session) {
      throw new Error("este encontro não possui estado de combate persistido");
    }

    const ledger = current.naturalDamageRecoveryLedger ?? {};
    if (Object.prototype.hasOwnProperty.call(ledger, idempotencyKey)) {
      const previous = ledger[idempotencyKey];
      if (previous === undefined) {
        throw new Error("o registro de idempotência da recuperação é inválido");
      }
      return { encounter: clone(current), summary: clone(previous) };
    }

    const participant = current.state.participants[targetId];
    const sessionParticipant = current.session.participants[targetId];
    if (!participant?.characterId) {
      throw new Error("o alvo não possui uma ficha vinculada");
    }
    if (!sessionParticipant) {
      throw new Error("o alvo não possui estado de sessão");
    }
    if (sessionParticipant.kind === "object") {
      throw new Error("objetos não recuperam Dano naturalmente");
    }
    if (sessionParticipant.noStamina === true) {
      throw new Error("Constructs não recuperam Dano naturalmente");
    }

    const result = recoverNaturalDamage(current.session, targetId);
    if (result.step.kind === "ineligible") {
      throw new Error(
        result.step.reason === "morto"
          ? "um alvo morto não recupera Dano naturalmente"
          : result.step.reason === "moribundo"
            ? "um alvo moribundo não recupera Dano naturalmente"
            : result.step.reason === "construct"
              ? "Constructs não recuperam Dano naturalmente"
              : "objetos não recuperam Dano naturalmente",
      );
    }

    const nextSession = result.state;
    const nextSessionParticipant = nextSession.participants[targetId];
    if (!nextSessionParticipant) {
      throw new Error("o alvo não possui estado de sessão");
    }
    const summary: EncounterNaturalDamageRecoverySummary = {
      participantId: targetId,
      label: participant.label,
      step: result.step,
      damage: nextSessionParticipant.damage,
      damageResistancePenalty: getDamageResistancePenalty(
        nextSessionParticipant,
      ),
      conditions: nextSessionParticipant.conditions.map(
        (condition) => condition.label,
      ),
    };
    const updated: EncounterDocument = {
      ...current,
      ...(result.changed ? { session: nextSession } : {}),
      naturalDamageRecoveryLedger: {
        ...ledger,
        [idempotencyKey]: summary,
      },
      version: current.version + 1,
      updatedAt: new Date(),
    };
    this.commitEncounterMutation(encounterId, updated);
    persist();
    emit();
    return { encounter: clone(updated), summary: clone(summary) };
  }
}

export function resetLocalEncounterRepositoryForTests(): void {
  const persisted = canUseStorage() ? localStorage.getItem(STORAGE_KEY) : null;
  const matchesMemory = persisted === serializeLocalEncounters();
  const hasActivePowerAttack = [...encountersById.values()].some((document) =>
    Object.values(document.state.participants).some(
      (participant) => participant.powerAttackManeuver !== undefined,
    ),
  );
  // Preserve test-authored snapshots used to simulate a storage reload, including
  // snapshots containing a turn-scoped Power Attack posture.
  encountersById.clear();
  localProposals.clear();
  localSensoryReceipts.length = 0;
  localSensoryEffects.clear();
  localSensoryChallenges.clear();
  listeners.clear();
  storageLoaded = false;
  if (
    canUseStorage() &&
    (persisted === null || (matchesMemory && !hasActivePowerAttack))
  ) {
    localStorage.removeItem(STORAGE_KEY);
  }
}
