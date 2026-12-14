import { calculateEquipmentPointBreakdown } from "@/modules/character-assets/domain/asset-budget";
import type { EncounterSensoryOptions } from "@/modules/encounter-session-state/application/execute-sensory-contact";
import type { SensoryEncounterCommand } from "@/modules/encounter-session-state/application/sensory-encounter-command";
import type { SensoryReceiptView } from "@/modules/encounter-session-state/application/sensory-private-receipt";
import type { EncounterPersonalPowerOptions } from "@/modules/encounter-session-state/application/personal-power-options";
import { type EncounterObjectPowerOptions } from "@/modules/encounter-session-state/application/object-power-profile";
import type { RicochetSelection } from "@/modules/encounter-session-state/application/ricochet-selection";
import type { EncounterCounteredDamageSummary } from "@/modules/encounter-session-state/application/execute-character-damage-attack";
import type { FortuneCommand, FortuneOptions } from "@/modules/hero-point-uses/domain/fortune-command";
import type { AttackTradeoffCaps, AttackTradeoffSubmission } from "@/modules/advantages/domain/attack-tradeoff";
import type { EncounterArrayInput, EncounterArrayOptions } from "@/modules/power-uses/domain/encounter-array-selection";
import { createConcentrationWeakenRecord } from "@/modules/power-uses/domain/concentration-weaken-ledger";
import { createNullifySuppression } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import type { ChargeMovementMode } from "@/modules/encounter-session-state/application/prepare-ground-charge";
import type { InterposeCommand } from "@/modules/encounter-session-state/application/interpose-damage";
import type { DemoralizeInput } from "@/modules/encounter-session-state";
import type {
  ComplicationProposal,
  ComplicationProposalCommand,
  ComplicationProposalInbox,
} from "@/modules/encounter-session-state/application/complication-proposals";
import type { CharacterDocument } from "@/lib/types/character";
import {
  getAlternateVehicleGroup,
  getCharacterAssetOperationalProfileViolations,
  type EquipmentVehicleProfile,
} from "@/modules/character-assets";
import { projectCharacterDefenses } from "@/modules/character-defense";
import type {
  HeroPointGrantOccurrence,
  HeroPointGrantSource,
} from "@/modules/session-state/domain/types";
import {
  createCharacterEncounterSessionRegistration,
  createInanimateObjectEncounterSessionRegistration,
  createEncounterSession,
  type EncounterCureEmpatheticOption,
  type EncounterCureEnergizingOption,
  type EncounterCureAtDistanceOption,
  type EncounterCureAtPerceptionOption,
  type EncounterCureDiseasePoisonOption,
  type EncounterCureDiseasePoisonAreaOption,
  type EncounterCureAreaOption,
  type EncounterCureStabilizeAreaOption,
  type EncounterCureAfflictionRecoveryOption,
  type EncounterCureResurrectionOption,
  type EncounterCureOption,
  type EncounterCureRestorativeOption,
  type EncounterCureStabilizeOption,
  type EncounterCureSummary,
  type EncounterCureTargetOption,
  type EncounterAfflictionAttackOption,
  type EncounterAfflictionAttackSummary,
  type EncounterAfflictionAreaOption,
  type EncounterAfflictionAreaTargetOption,
  type EncounterAfflictionAreaSummary,
  type EncounterAfflictionSecondaryOption,
  type EncounterAfflictionSecondarySummary,
  type EncounterAfflictionMultiattackOption,
  type EncounterAfflictionMultiattackSummary,
  type EncounterAfflictionSplitOption,
  type EncounterAfflictionSplitSummary,
  type EncounterDamageAttackOption,
  type EncounterDamageAttackSummary,
  type EncounterVehicleDamageAttackSummary,
  type EncounterVehicleDamageTargetOption,
  type EncounterObjectAttackMode,
  type EncounterObjectDamageAttackSummary,
  type EncounterDamageAreaOption,
  type EncounterDamageAreaSummary,
  type EncounterDamageRangedAreaOption,
  type EncounterDamageRangedAreaSummary,
  type EncounterDamageRangedLineAreaOption,
  type EncounterDamageRangedLineAreaSummary,
  type EncounterDamageCloseConeAreaOption,
  type EncounterDamageCloseConeAreaSummary,
  type EncounterDamageCloseLineAreaOption,
  type EncounterDamageCloseLineAreaSummary,
  type EncounterDamagePerceptionAreaOption,
  type EncounterDamagePerceptionAreaSummary,
  type EncounterDamagePerceptionLineAreaOption,
  type EncounterDamagePerceptionLineAreaSummary,
  type EncounterDamageMultiattackOption,
  type EncounterDamageMultiattackSummary,
  type EncounterDamageSplitOption,
  type EncounterDamageSplitSummary,
  type EncounterDamageSecondaryOption,
  type EncounterDamageSecondarySummary,
  type EncounterNullifyAttackOption,
  type EncounterNullifySummary,
  type EncounterNullifyTargetOption,
  type EncounterNullifySimultaneousAttackOption,
  type EncounterNullifySimultaneousSummary,
  type EncounterNullifySimultaneousTargetOption,
  type EncounterNullifyAreaAttackOption,
  type EncounterNullifyAreaGeometryInput,
  type EncounterNullifyAreaSummary,
  type EncounterNullifyAreaTargetOption,
  type EncounterSessionRegistration,
  type EncounterTeamDamageParticipantOption,
  type EncounterTeamDamageSummary,
  type EncounterTeamDamageTargetOption,
  type EncounterTeamAfflictionParticipantOption,
  type EncounterTeamAfflictionSummary,
  type EncounterTeamAfflictionTargetOption,
  type EncounterTeamWeakenParticipantOption,
  type EncounterTeamWeakenSummary,
  type EncounterTeamWeakenTargetOption,
  type EncounterWeakenAttackOption,
  type EncounterWeakenAttackSummary,
  type EncounterWeakenMultiattackOption,
  type EncounterWeakenMultiattackSummary,
  type EncounterWeakenSplitOption,
  type EncounterWeakenSplitSummary,
  type StandUpCheckSummary,
} from "@/modules/encounter-session-state";
import type { EncounterNullifyAreaRangePerceptionInput } from "@/modules/encounter-session-state/application/execute-character-nullify-area";
import type { TeamAttackMemberRole } from "@/modules/combat-resolution";
import { createSessionState } from "@/modules/session-state";
import type {
  ComplicationOccurrence,
  NaturalDamageRecoveryStep,
  InanimateObjectDamageIntent,
  InanimateObjectProfile,
  SessionState,
} from "@/modules/session-state";
import {
  applyEncounterEvent,
  assertEncounterCreationAuthorized,
  createCharacterEncounterParticipantId,
  resolveInitiativeCheck,
  resolveInitiativeTies,
  type EncounterEventCommand,
  type EncounterState,
  type EncounterVehicleOperatorSnapshot,
  type EncounterVehicleCampaignContext,
  type EncounterStandUpProfile,
  type InitiativeRoller,
  type InitiativeProfile,
  type InitiativeResolvedParticipant,
  createEncounterState,
  getEffectiveCharacterSizeRank,
  attachVehicleToEncounterParticipant,
} from "@/modules/encounter-state";
import { applySessionEvent } from "@/modules/session-state";

export interface LegacyEncounterParticipantDraft {
  kind?: never;
  userId: string;
  label: string;
  initiative: number;
  tiebreaker?: number;
  characterId?: never;
  vehicleAssetId?: never;
}

export interface CharacterEncounterParticipantDraft {
  kind?: never;
  userId: string;
  characterId: string;
  /** Treat the GM-owned linked sheet as a non-player participant. */
  npcCampaignId?: string;
  vehicleAssetId?: string;
  /** Campaign registry source for a shared vehicle; absent for personal assets. */
  vehicleCampaignId?: string;
  label?: never;
  initiative?: never;
  tiebreaker?: never;
}

export interface ObjectEncounterParticipantDraft {
  kind: "object";
  participantId: string;
  label: string;
  initiative: number;
  objectProfile: InanimateObjectProfile;
  heldByParticipantId?: string;
  objectAttachment?: "held" | "worn";
  tiebreaker?: number;
  userId?: never;
  characterId?: never;
  vehicleAssetId?: never;
}

export type EncounterParticipantDraft =
  | LegacyEncounterParticipantDraft
  | CharacterEncounterParticipantDraft
  | ObjectEncounterParticipantDraft;

export interface ResolvedEncounterParticipant {
  userId?: string;
  participantId?: string;
  kind?: "object";
  npcCampaignId?: string;
  label: string;
  initiative: number;
  sizeRank?: number;
  characterId?: string;
  vehicleAssetId?: string;
  vehicleLabel?: string;
  vehicleProfile?: EquipmentVehicleProfile;
  vehicleOperator?: EncounterVehicleOperatorSnapshot;
  vehicleCampaignContext?: EncounterVehicleCampaignContext;
  objectProfile?: InanimateObjectProfile;
  heldByParticipantId?: string;
  objectAttachment?: "held" | "worn";
  profileImage?: string;
  sessionRegistration?: EncounterSessionRegistration;
  initiativeProfile?: InitiativeProfile;
  canSeizeInitiative?: boolean;
  canAvoidSurpriseVulnerability?: boolean;
  standUpProfile?: EncounterStandUpProfile;
  canStandUpInstantly?: boolean;
  initiativeTieBreak?: {
    dodge: number;
    agility: number;
    awareness: number;
    rolls: readonly number[];
  };
  tiebreaker?: number;
}

export function getResolvedEncounterParticipantId(
  participant: Pick<
    ResolvedEncounterParticipant,
    "userId" | "characterId" | "participantId"
  >,
): string {
  if (participant.participantId !== undefined) {
    return participant.participantId.trim();
  }
  if (participant.characterId !== undefined) {
    if (participant.userId === undefined) {
      throw new Error("a character participant requires an owning user");
    }
    return createCharacterEncounterParticipantId(
      participant.userId,
      participant.characterId,
    );
  }
  return participant.userId?.trim() ?? "";
}

export interface EncounterCharacterOption {
  portrait?: string;
  id: string;
  userId: string;
  label: string;
  vehicles: readonly EncounterVehicleOption[];
  npcCampaigns?: readonly { id: string; name: string }[];
}

export interface EncounterVehicleOption {
  id: string;
  label: string;
  profile: EquipmentVehicleProfile;
  campaignId?: string;
}

export type EncounterCharacterResolver = (
  userId: string,
  characterId: string,
) => Promise<CharacterDocument | null>;

export interface EncounterCampaignVehicleSnapshot {
  ownerCharacter: CharacterDocument;
  context: EncounterVehicleCampaignContext;
}

export type EncounterCampaignVehicleResolver = (
  campaignId: string,
  vehicleAssetId: string,
  operator: { userId: string; characterId: string },
) => Promise<EncounterCampaignVehicleSnapshot | null>;

export type EncounterStatus = "active" | "ended";

export interface EncounterDocument {
  id: string;
  adminId: string;
  title: string;
  participantUserIds: readonly string[];
  tabletop?: true;
  hiddenFromOtherAdmins?: true;
  state: EncounterState;
  session?: SessionState;
  vehicleCollisionLedger?: Readonly<
    Record<
      string,
      import("@/modules/encounter-state/domain/vehicle-collision-types").EncounterVehicleCollisionReceipt
    >
  >;
  status: EncounterStatus;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  /** Transient check result returned by stand-up actions; not persisted. */
  standUpCheck?: StandUpCheckSummary;
  equipmentRepairAttempt?: import("@/modules/equipment-repair/application/attempt-equipment-repair").EquipmentRepairAttemptSummary;
  naturalDamageRecoveryLedger?: Readonly<
    Record<string, EncounterNaturalDamageRecoverySummary>
  >;
}

export interface CreateEncounterInput {
  title: string;
  tabletop?: true;
  hiddenFromOtherAdmins?: true;
  prepareInitiative?: boolean;
  participants: readonly EncounterParticipantDraft[];
}

export type TabletopPlacement = { x: number; y: number };

export type TabletopCommand =
  | import("@/modules/encounter-state/domain/tabletop-scene-assets").TabletopSceneAssetCommand
  | { type: "place-existing-piece"; participantId: string; position: TabletopPlacement; expectedVersion: number }
  | { type: "set-visibility"; hiddenFromOtherAdmins: boolean; expectedVersion: number }
  | { type: "invite"; email: string }
  | { type: "remove-table"; expectedVersion: number }
  | { type: "remove-piece"; participantId: string; expectedVersion: number }
  | { type: "offer-sheet"; characterId: string }
  | { type: "withdraw-sheet"; characterId: string }
  | { type: "add-offered-sheet"; userId: string; characterId: string; position?: TabletopPlacement; expectedVersion?: number }
  | { type: "add-account-sheet"; userId: string; characterId: string; position: TabletopPlacement; expectedVersion: number }
  | { type: "end-combat"; expectedVersion: number }
  | { type: "join-combat"; participantId: string; expectedVersion: number }
  | { type: "leave-combat"; participantId: string; expectedVersion: number }
  | { type: "add-object"; label: string; material: Exclude<import("@/modules/session-state").InanimateObjectMaterial, "super-alloy"> }
  | { type: "revoke"; userId: string }
  | { type: "add-character"; characterId: string; vehicleAssetId?: string; position?: TabletopPlacement; expectedVersion?: number };

export interface TabletopGuest {
  userId: string;
  label: string;
}

export interface TabletopSheetOffer {
  portrait?: string;
  userId: string;
  characterId: string;
  label: string;
}

export type TabletopCombatMembershipCommand = Extract<TabletopCommand, { type: "join-combat" | "leave-combat" }>;

export function canManageEncounter(
  encounter: Pick<EncounterDocument, "adminId" | "tabletop">,
  userId: string,
  isSiteAdministrator: boolean,
): boolean {
  return isSiteAdministrator && (encounter.tabletop === true || encounter.adminId === userId);
}

export interface DuplicateEncounterInput {
  title: string;
}

export interface EncounterNaturalDamageRecoveryTargetOption {
  participantId: string;
  label: string;
  step: NaturalDamageRecoveryStep;
  damage: number;
  damageResistancePenalty: number;
  conditions: readonly string[];
}

export type EncounterNaturalDamageRecoverySummary =
  EncounterNaturalDamageRecoveryTargetOption;

export interface EncounterNaturalDamageRecoveryOptions {
  targets: readonly EncounterNaturalDamageRecoveryTargetOption[];
}

export interface ExecuteEncounterNaturalDamageRecoveryInput {
  targetId: string;
  idempotencyKey: string;
}

export interface EncounterNaturalDamageRecoveryExecution {
  encounter: EncounterDocument;
  summary: EncounterNaturalDamageRecoverySummary;
}

export interface EncounterStandUpExecution {
  encounter: EncounterDocument;
  check?: StandUpCheckSummary;
}


export interface EncounterComplicationOption {
  id: string;
  name: string;
  description: string;
}

export interface EncounterComplicationTargetOption {
  participantId: string;
  label: string;
  complications: readonly EncounterComplicationOption[];
}

export interface EncounterComplicationOptions {
  targets: readonly EncounterComplicationTargetOption[];
}

export interface ExecuteEncounterComplicationInput {
  occurrenceId: string;
  participantId: string;
  complicationId: string;
  description: string;
}

export interface EncounterComplicationExecution {
  encounter: EncounterDocument;
  occurrence: ComplicationOccurrence;
  duplicate: boolean;
}

export type EncounterHeroPointGrantSource = Exclude<
  HeroPointGrantSource,
  "complication"
>;

export interface ExecuteEncounterHeroPointGrantInput {
  occurrenceId: string;
  participantId: string;
  source: EncounterHeroPointGrantSource;
  reason: string;
}

export interface EncounterHeroPointGrantExecution {
  encounter: EncounterDocument;
  grant: HeroPointGrantOccurrence;
  duplicate: boolean;
}

export interface EncounterDamageTargetOption {
  participantId: string;
  label: string;
}

export type EncounterDamageVehicleTargetOption =
  EncounterVehicleDamageTargetOption;

export interface EncounterDamageObjectTargetOption {
  participantId: string;
  label: string;
  objectAttackModes: readonly EncounterObjectAttackMode[];
  heldByParticipantId?: string;
  objectAttachment?: "held" | "worn";
  holderLabel?: string;
}

export interface EncounterDamageAttackOptions {
  actorId: string;
  chargeModes?: readonly { mode: ChargeMovementMode; label: string }[];
  /** Server-resolved per-character cap: 2 for the basic maneuver, 5 with Power Attack. */
  maxPowerAttackPenalty?: number;
  attackTradeoffCaps?: AttackTradeoffCaps;
  /** Active server-stored tradeoff, locked until the actor's next turn. */
  activePowerAttackPenalty?: number;
  attacks: readonly EncounterDamageAttackOption[];
  areaBursts: readonly EncounterDamageAreaOption[];
  areaCloseCones: readonly EncounterDamageCloseConeAreaOption[];
  areaCloseLines: readonly EncounterDamageCloseLineAreaOption[];
  areaRangedBursts: readonly EncounterDamageRangedAreaOption[];
  areaRangedLines: readonly EncounterDamageRangedLineAreaOption[];
  areaPerceptions: readonly EncounterDamagePerceptionAreaOption[];
  areaPerceptionLines: readonly EncounterDamagePerceptionLineAreaOption[];
  multiattacks: readonly EncounterDamageMultiattackOption[];
  splits: readonly EncounterDamageSplitOption[];
  secondaries: readonly EncounterDamageSecondaryOption[];
  targets: readonly EncounterDamageTargetOption[];
  vehicleTargets: readonly EncounterDamageVehicleTargetOption[];
  objectTargets: readonly EncounterDamageObjectTargetOption[];
  areaPerceptionTargets: readonly EncounterDamageTargetOption[];
}

export interface EncounterCureOptions {
  actorId: string;
  cures: readonly EncounterCureOption[];
  empatheticCures: readonly EncounterCureEmpatheticOption[];
  energizingCures: readonly EncounterCureEnergizingOption[];
  diseasePoisonCures: readonly EncounterCureDiseasePoisonOption[];
  diseasePoisonAreaCures: readonly EncounterCureDiseasePoisonAreaOption[];
  areaCures: readonly EncounterCureAreaOption[];
  stabilizeAreaCures: readonly EncounterCureStabilizeAreaOption[];
  afflictionRecoveryCures: readonly EncounterCureAfflictionRecoveryOption[];
  resurrections: readonly EncounterCureResurrectionOption[];
  distanceCures: readonly EncounterCureAtDistanceOption[];
  perceptionCures: readonly EncounterCureAtPerceptionOption[];
  stabilizations: readonly EncounterCureStabilizeOption[];
  restorations: readonly EncounterCureRestorativeOption[];
  persistentRestorations: readonly EncounterCureRestorativeOption[];
  targets: readonly EncounterCureTargetOption[];
  empatheticTargets: readonly EncounterCureTargetOption[];
  energizingTargets: readonly EncounterCureTargetOption[];
  diseasePoisonTargets: readonly EncounterCureTargetOption[];
  diseasePoisonAreaTargets: readonly EncounterCureTargetOption[];
  areaTargets: readonly EncounterCureTargetOption[];
  stabilizeAreaTargets: readonly EncounterCureTargetOption[];
  distanceTargets: readonly EncounterCureTargetOption[];
  perceptionTargets: readonly EncounterCureTargetOption[];
  stabilizationTargets: readonly EncounterCureTargetOption[];
  resurrectionTargets: readonly EncounterCureTargetOption[];
}

export interface ExecuteEncounterCureSingleInput {
  powerId: string;
  effectId: string;
  targetId: string;
  /** Optional optimistic guard for an action opened directly from the map. */
  expectedVersion?: number;
  traitId?: string;
  mode?:
    | "stabilize"
    | "restorative"
    | "restorative-persistent"
    | "at-distance"
    | "at-perception"
    | "empathetic"
    | "energizing"
    | "disease-poison";
}

export interface ExecuteEncounterCureDiseasePoisonAreaInput {
  powerId: string;
  effectId: string;
  targetIds: readonly string[];
  mode: "disease-poison-area";
}

export interface ExecuteEncounterCureAreaInput {
  powerId: string;
  effectId: string;
  targetIds: readonly string[];
  mode: "area";
}

export interface ExecuteEncounterCureStabilizeAreaInput {
  powerId: string;
  effectId: string;
  targetIds: readonly string[];
  mode: "stabilize-area";
}

export interface ExecuteEncounterCureAfflictionRecoveryInput {
  powerId: string;
  effectId: string;
  targetId: string;
  afflictionSourceParticipantId: string;
  afflictionPowerId: string;
  afflictionEffectId: string;
  mode: "affliction-recovery";
}

export interface ExecuteEncounterCureResurrectionInput {
  powerId: string;
  effectId: string;
  targetId: string;
  minutesSinceDeath: number;
  mode: "resurrection";
}

export type ExecuteEncounterCureInput =
  | ExecuteEncounterCureSingleInput
  | ExecuteEncounterCureDiseasePoisonAreaInput
  | ExecuteEncounterCureAreaInput
  | ExecuteEncounterCureStabilizeAreaInput
  | ExecuteEncounterCureAfflictionRecoveryInput
  | ExecuteEncounterCureResurrectionInput;

export interface EncounterCureExecution {
  encounter: EncounterDocument;
  summary: EncounterCureSummary;
}

export interface ExecuteEncounterDamageAttackInput extends AttackTradeoffSubmission {
  minionRoutineVersion?: number;
  /** Requests Bônus and binds it to the rendered encounter snapshot. */
  extraEffortBonusVersion?: number;
  /** Exact public announcement for a direct attack; allows safe retry. */
  counteringDeclarationId?: string;
  powerId: string;
  effectId: string;
  targetId: string;
  powerAttackPenalty?: number;
  chargeDestination?: { x: number; y: number };
  chargeMode?: ChargeMovementMode;
  ricochet?: RicochetSelection;
}

export interface ExecuteEncounterDamageVehicleInput {
  powerId: string;
  effectId: string;
  targetId: string;
  vehicleAssetId: string;
  mode: "vehicle";
  damageMode: "feature-loss" | "circumstance-penalty";
}

export interface ExecuteEncounterDamageObjectInput {
  powerId: string;
  effectId: string;
  targetId: string;
  mode: "object";
  objectAttackMode: EncounterObjectAttackMode;
  intent: InanimateObjectDamageIntent;
}

export interface ExecuteEncounterDamageAreaInput {
  powerId: string;
  effectId: string;
  mode: "area-burst";
}

export interface ExecuteEncounterDamageRangedAreaInput {
  powerId: string;
  effectId: string;
  mode: "area-ranged-burst";
  geometry: {
    shape: "burst";
    origin: { x: number; y: number };
  };
}

export interface ExecuteEncounterDamageRangedLineAreaInput {
  powerId: string;
  effectId: string;
  mode: "area-ranged-line";
  geometry: {
    shape: "line";
    origin: { x: number; y: number };
    direction: { x: number; y: number };
  };
}

export interface ExecuteEncounterDamageCloseConeAreaInput {
  powerId: string;
  effectId: string;
  mode: "area-close-cone";
  geometry: {
    shape: "cone";
    direction: { x: number; y: number };
  };
}

export interface ExecuteEncounterDamageCloseLineAreaInput {
  powerId: string;
  effectId: string;
  mode: "area-close-line";
  geometry: {
    shape: "line";
    direction: { x: number; y: number };
  };
}

export interface ExecuteEncounterDamagePerceptionAreaInput {
  powerId: string;
  effectId: string;
  mode: "area-perception";
  geometry: {
    shape: "burst";
    origin: { x: number; y: number };
  };
  perception: {
    sense: string;
    originPerceived: true;
    targetEvidence: readonly {
      targetId: string;
      sense: string;
      targetPointPerceived: true;
    }[];
  };
  selection?: {
    mode: "selective";
    targetIds: readonly string[];
  };
}

export interface ExecuteEncounterDamagePerceptionLineAreaInput {
  powerId: string;
  effectId: string;
  mode: "area-perception-line";
  geometry: {
    shape: "line";
    origin: { x: number; y: number };
    direction: { x: number; y: number };
  };
  perception: {
    sense: string;
    originPerceived: true;
    targetEvidence: readonly {
      targetId: string;
      sense: string;
      targetPointPerceived: true;
    }[];
  };
  selection?: {
    mode: "selective";
    targetIds: readonly string[];
  };
}

export interface ExecuteEncounterDamageMultiattackInput {
  powerId: string;
  effectId: string;
  targetIds: readonly string[];
  mode: "multiattack";
  powerAttackPenalty?: number;
}

export interface ExecuteEncounterDamageSplitInput {
  powerId: string;
  effectId: string;
  targetIds: readonly string[];
  targetRanks: readonly number[];
  mode: "split";
  powerAttackPenalty?: number;
}

export interface ExecuteEncounterDamageSecondaryInput {
  powerId: string;
  effectId: string;
  targetId: string;
  mode: "secondary";
}

export type ExecuteEncounterDamageInput =
  | ExecuteEncounterDamageAttackInput
  | ExecuteEncounterDamageVehicleInput
  | ExecuteEncounterDamageObjectInput
  | ExecuteEncounterDamageAreaInput
  | ExecuteEncounterDamageCloseConeAreaInput
  | ExecuteEncounterDamageCloseLineAreaInput
  | ExecuteEncounterDamageRangedAreaInput
  | ExecuteEncounterDamageRangedLineAreaInput
  | ExecuteEncounterDamagePerceptionAreaInput
  | ExecuteEncounterDamagePerceptionLineAreaInput
  | ExecuteEncounterDamageMultiattackInput
  | ExecuteEncounterDamageSplitInput
  | ExecuteEncounterDamageSecondaryInput;

export interface EncounterDamageAttackExecution {
  encounter: EncounterDocument;
  summary:
    | EncounterCounteredDamageSummary
    | EncounterDamageAttackSummary
    | EncounterVehicleDamageAttackSummary
    | EncounterObjectDamageAttackSummary;
}

export interface EncounterDamageAreaExecution {
  encounter: EncounterDocument;
  summary: EncounterDamageAreaSummary;
}

export interface EncounterDamageRangedAreaExecution {
  encounter: EncounterDocument;
  summary: EncounterDamageRangedAreaSummary;
}

export interface EncounterDamageRangedLineAreaExecution {
  encounter: EncounterDocument;
  summary: EncounterDamageRangedLineAreaSummary;
}

export interface EncounterDamageCloseConeAreaExecution {
  encounter: EncounterDocument;
  summary: EncounterDamageCloseConeAreaSummary;
}

export interface EncounterDamageCloseLineAreaExecution {
  encounter: EncounterDocument;
  summary: EncounterDamageCloseLineAreaSummary;
}

export interface EncounterDamagePerceptionAreaExecution {
  encounter: EncounterDocument;
  summary: EncounterDamagePerceptionAreaSummary;
}

export interface EncounterDamagePerceptionLineAreaExecution {
  encounter: EncounterDocument;
  summary: EncounterDamagePerceptionLineAreaSummary;
}

export interface EncounterDamageMultiattackExecution {
  encounter: EncounterDocument;
  summary: EncounterDamageMultiattackSummary;
}

export interface EncounterDamageSplitExecution {
  encounter: EncounterDocument;
  summary: EncounterDamageSplitSummary;
}

export interface EncounterDamageSecondaryExecution {
  encounter: EncounterDocument;
  summary: EncounterDamageSecondarySummary;
}

export interface EncounterDamageExecution {
  encounter: EncounterDocument;
  summary:
    | EncounterDamageAttackSummary
    | EncounterVehicleDamageAttackSummary
    | EncounterObjectDamageAttackSummary
    | EncounterDamageAreaSummary
    | EncounterDamageCloseConeAreaSummary
    | EncounterDamageCloseLineAreaSummary
    | EncounterDamageRangedAreaSummary
    | EncounterDamageRangedLineAreaSummary
    | EncounterDamagePerceptionAreaSummary
    | EncounterDamagePerceptionLineAreaSummary
    | EncounterDamageMultiattackSummary
    | EncounterDamageSplitSummary
    | EncounterDamageSecondarySummary;
}

export interface EncounterNullifyAttackOptions {
  actorId: string;
  attacks: readonly EncounterNullifyAttackOption[];
  targets: readonly EncounterNullifyTargetOption[];
}

export interface ExecuteEncounterNullifyInput {
  powerId: string;
  effectId: string;
  targetId: string;
  targetPowerId: string;
  targetEffectId: string;
}

export interface EncounterNullifyAttackExecution {
  encounter: EncounterDocument;
  summary: EncounterNullifySummary;
}

export interface EncounterNullifySimultaneousOptions {
  actorId: string;
  attacks: readonly EncounterNullifySimultaneousAttackOption[];
  targets: readonly EncounterNullifySimultaneousTargetOption[];
}

export interface ExecuteEncounterNullifySimultaneousInput {
  powerId: string;
  effectId: string;
  targetId: string;
  targetEffectIds?: readonly string[];
}

export interface EncounterNullifySimultaneousExecution {
  encounter: EncounterDocument;
  summary: EncounterNullifySimultaneousSummary;
}

export interface EncounterNullifyAreaOptions {
  actorId: string;
  attacks: readonly EncounterNullifyAreaAttackOption[];
  targets: readonly EncounterNullifyAreaTargetOption[];
}

export interface ExecuteEncounterNullifyAreaInput {
  expectedVersion?: number;
  powerId: string;
  effectId: string;
  geometry?: EncounterNullifyAreaGeometryInput;
  perception?: EncounterNullifyAreaRangePerceptionInput;
  targets: readonly {
    targetId: string;
    targetPowerId: string;
    targetEffectId: string;
  }[];
}

export interface EncounterNullifyAreaExecution {
  encounter: EncounterDocument;
  summary: EncounterNullifyAreaSummary;
}

export interface EncounterAfflictionTargetOption {
  participantId: string;
  label: string;
}

export interface EncounterAfflictionAttackOptions {
  actorId: string;
  attacks: readonly EncounterAfflictionAttackOption[];
  secondaries: readonly EncounterAfflictionSecondaryOption[];
  multiattacks: readonly EncounterAfflictionMultiattackOption[];
  splits: readonly EncounterAfflictionSplitOption[];
  targets: readonly EncounterAfflictionTargetOption[];
  areaPerceptions: readonly EncounterAfflictionAreaOption[];
  areaTargets: readonly EncounterAfflictionAreaTargetOption[];
  maxPowerAttackPenalty?: number;
  attackTradeoffCaps?: AttackTradeoffCaps;
  activePowerAttackPenalty?: number;
}

export interface ExecuteEncounterAfflictionAttackInput extends AttackTradeoffSubmission {
  expectedVersion?: number;
  minionRoutineVersion?: number;
  mode?: "single";
  mountedVehicleAssetId?: string;
  powerId: string;
  effectId: string;
  targetId: string;
  powerAttackPenalty?: number;
}

export interface ExecuteEncounterAfflictionAreaInput {
  expectedVersion?: number;
  mode: "area-perception";
  powerId: string;
  effectId: string;
  geometry: {
    shape: "burst";
    origin: { x: number; y: number };
  };
  perception: {
    sense: string;
    originPerceived: true;
    targetEvidence: readonly {
      targetId: string;
      sense: string;
      targetPointPerceived: true;
    }[];
  };
}

export interface ExecuteEncounterAfflictionMultiattackInput {
  mode: "multiattack";
  powerId: string;
  effectId: string;
  targetIds: readonly string[];
  powerAttackPenalty?: number;
}

export interface ExecuteEncounterAfflictionSecondaryInput {
  mode: "secondary";
  powerId: string;
  effectId: string;
  targetId: string;
}

export interface ExecuteEncounterAfflictionSplitInput {
  mode: "split";
  powerId: string;
  effectId: string;
  targetIds: readonly string[];
  targetRanks: readonly number[];
  powerAttackPenalty?: number;
}

export type ExecuteEncounterAfflictionInput =
  | ExecuteEncounterAfflictionAttackInput
  | ExecuteEncounterAfflictionAreaInput
  | ExecuteEncounterAfflictionSecondaryInput
  | ExecuteEncounterAfflictionMultiattackInput
  | ExecuteEncounterAfflictionSplitInput;

export interface EncounterAfflictionAttackExecution {
  encounter: EncounterDocument;
  summary:
    | EncounterAfflictionAttackSummary
    | EncounterAfflictionAreaSummary
    | EncounterAfflictionSecondarySummary
    | EncounterAfflictionMultiattackSummary
    | EncounterAfflictionSplitSummary;
}

export interface EncounterTeamDamageAttackOptions {
  actorId: string;
  participants: readonly EncounterTeamDamageParticipantOption[];
  targets: readonly EncounterTeamDamageTargetOption[];
}

export interface ExecuteEncounterTeamDamageMemberInput {
  participantId: string;
  powerId: string;
  effectId: string;
  role: TeamAttackMemberRole;
}

export interface ExecuteEncounterTeamDamageInput {
  targetId: string;
  members: readonly ExecuteEncounterTeamDamageMemberInput[];
}

export interface EncounterTeamDamageAttackExecution {
  encounter: EncounterDocument;
  summary: EncounterTeamDamageSummary;
}

export interface EncounterTeamWeakenAttackOptions {
  actorId: string;
  participants: readonly EncounterTeamWeakenParticipantOption[];
  targets: readonly EncounterTeamWeakenTargetOption[];
}

export interface ExecuteEncounterTeamWeakenMemberInput {
  participantId: string;
  powerId: string;
  effectId: string;
  role: TeamAttackMemberRole;
}

export interface ExecuteEncounterTeamWeakenInput {
  targetId: string;
  members: readonly ExecuteEncounterTeamWeakenMemberInput[];
}

export interface EncounterTeamWeakenAttackExecution {
  encounter: EncounterDocument;
  summary: EncounterTeamWeakenSummary;
}

export interface EncounterTeamAfflictionAttackOptions {
  actorId: string;
  participants: readonly EncounterTeamAfflictionParticipantOption[];
  targets: readonly EncounterTeamAfflictionTargetOption[];
}

export interface ExecuteEncounterTeamAfflictionMemberInput {
  participantId: string;
  powerId: string;
  effectId: string;
  role: TeamAttackMemberRole;
}

export interface ExecuteEncounterTeamAfflictionInput {
  targetId: string;
  members: readonly ExecuteEncounterTeamAfflictionMemberInput[];
}

export interface EncounterTeamAfflictionAttackExecution {
  encounter: EncounterDocument;
  summary: EncounterTeamAfflictionSummary;
}

export interface EncounterWeakenTargetOption {
  participantId: string;
  label: string;
}

export interface EncounterWeakenAttackOptions {
  actorId: string;
  attacks: readonly EncounterWeakenAttackOption[];
  multiattacks: readonly EncounterWeakenMultiattackOption[];
  splits: readonly EncounterWeakenSplitOption[];
  targets: readonly EncounterWeakenTargetOption[];
  maxPowerAttackPenalty?: number;
  attackTradeoffCaps?: AttackTradeoffCaps;
  activePowerAttackPenalty?: number;
}

export interface ExecuteEncounterWeakenAttackInput extends AttackTradeoffSubmission {
  expectedVersion?: number;
  minionRoutineVersion?: number;
  mode?: "single";
  powerId: string;
  effectId: string;
  targetId: string;
  powerAttackPenalty?: number;
}

export interface ExecuteEncounterWeakenMultiattackInput {
  mode: "multiattack";
  powerId: string;
  effectId: string;
  targetIds: readonly string[];
  powerAttackPenalty?: number;
}

export interface ExecuteEncounterWeakenSplitInput {
  mode: "split";
  powerId: string;
  effectId: string;
  targetIds: readonly string[];
  targetRanks: readonly number[];
  powerAttackPenalty?: number;
}

export type ExecuteEncounterWeakenInput =
  | ExecuteEncounterWeakenAttackInput
  | ExecuteEncounterWeakenMultiattackInput
  | ExecuteEncounterWeakenSplitInput;

export interface EncounterWeakenAttackExecution {
  encounter: EncounterDocument;
  summary:
    | EncounterWeakenAttackSummary
    | EncounterWeakenMultiattackSummary
    | EncounterWeakenSplitSummary;
}

export type EncounterUnsubscribe = () => void;

export interface EncounterRepository {
  listSensoryActionOptions(encounterId: string, actorId: string): Promise<EncounterSensoryOptions>;
  listSensoryReceipts(encounterId: string, versions: readonly number[]): Promise<readonly SensoryReceiptView[]>;
  executeSensoryAction(encounterId: string, command: SensoryEncounterCommand): Promise<SensoryReceiptView>;
  listFortuneOptions(encounterId: string, actorId: string): Promise<FortuneOptions>;
  applyFortuneCommand(encounterId: string, command: FortuneCommand): Promise<EncounterDocument>;
  executeDemoralize(
    encounterId: string,
    input: DemoralizeInput,
  ): Promise<EncounterDocument>;
  createEncounter(input: CreateEncounterInput): Promise<EncounterDocument>;
  updateTabletop(encounterId: string, command: TabletopCommand): Promise<EncounterDocument>;
  listTabletopGuests(encounterId: string): Promise<TabletopGuest[]>;
  listTabletopSheetOffers(encounterId: string): Promise<TabletopSheetOffer[]>;
  duplicateEncounter(
    encounterId: string,
    input: DuplicateEncounterInput,
  ): Promise<EncounterDocument>;
  listAvailableCharacters(userId: string): Promise<EncounterCharacterOption[]>;
  onAvailableEncounters(
    callback: (encounters: EncounterDocument[]) => void,
    onError?: (error: Error) => void,
  ): EncounterUnsubscribe;
  applyEvent(
    encounterId: string,
    event: EncounterEventCommand,
  ): Promise<EncounterDocument>;
  listNaturalDamageRecoveryOptions(
    encounterId: string,
  ): Promise<EncounterNaturalDamageRecoveryOptions>;
  executeNaturalDamageRecovery(
    encounterId: string,
    input: ExecuteEncounterNaturalDamageRecoveryInput,
  ): Promise<EncounterNaturalDamageRecoveryExecution>;
  listComplicationProposals(encounterId: string): Promise<ComplicationProposalInbox>;
  applyComplicationProposal(encounterId: string, input: ComplicationProposalCommand): Promise<ComplicationProposal>;
  listComplicationOptions(
    encounterId: string,
  ): Promise<EncounterComplicationOptions>;
  executeComplication(
    encounterId: string,
    input: ExecuteEncounterComplicationInput,
  ): Promise<EncounterComplicationExecution>;
  executeHeroPointGrant(
    encounterId: string,
    input: ExecuteEncounterHeroPointGrantInput,
  ): Promise<EncounterHeroPointGrantExecution>;
  applyInterposeCommand(
    encounterId: string,
    command: InterposeCommand,
  ): Promise<EncounterDocument>;
  listDynamicArrayOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterArrayOptions>;
  allocateDynamicArray(
    encounterId: string,
    input: EncounterArrayInput,
    gmTurnVersion?: number,
  ): Promise<EncounterDocument>;
  listPersonalPowerOptions(encounterId: string, chosenActorId?: string): Promise<EncounterPersonalPowerOptions>;
  listObjectPowerOptions(encounterId: string): Promise<EncounterObjectPowerOptions>;
  listDamageAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterDamageAttackOptions>;
  executeDamageAttack(
    encounterId: string,
    input: ExecuteEncounterDamageInput,
    gmTurnVersion?: number,
  ): Promise<EncounterDamageExecution>;
  listCureOptions(encounterId: string, gmTurnVersion?: number): Promise<EncounterCureOptions>;
  executeCure(
    encounterId: string,
    input: ExecuteEncounterCureInput,
    gmTurnVersion?: number,
  ): Promise<EncounterCureExecution>;
  listNullifyAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterNullifyAttackOptions>;
  executeNullifyAttack(
    encounterId: string,
    input: ExecuteEncounterNullifyInput,
    gmTurnVersion?: number,
  ): Promise<EncounterNullifyAttackExecution>;
  listNullifySimultaneousOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterNullifySimultaneousOptions>;
  executeNullifySimultaneous(
    encounterId: string,
    input: ExecuteEncounterNullifySimultaneousInput,
    gmTurnVersion?: number,
  ): Promise<EncounterNullifySimultaneousExecution>;
  listNullifyAreaOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterNullifyAreaOptions>;
  executeNullifyArea(
    encounterId: string,
    input: ExecuteEncounterNullifyAreaInput,
    gmTurnVersion?: number,
  ): Promise<EncounterNullifyAreaExecution>;
  listAfflictionAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterAfflictionAttackOptions>;
  executeAfflictionAttack(
    encounterId: string,
    input: ExecuteEncounterAfflictionInput,
    gmTurnVersion?: number,
  ): Promise<EncounterAfflictionAttackExecution>;
  listTeamDamageAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterTeamDamageAttackOptions>;
  executeTeamDamageAttack(
    encounterId: string,
    input: ExecuteEncounterTeamDamageInput,
    gmTurnVersion?: number,
  ): Promise<EncounterTeamDamageAttackExecution>;
  listTeamWeakenAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterTeamWeakenAttackOptions>;
  executeTeamWeakenAttack(
    encounterId: string,
    input: ExecuteEncounterTeamWeakenInput,
    gmTurnVersion?: number,
  ): Promise<EncounterTeamWeakenAttackExecution>;
  listTeamAfflictionAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterTeamAfflictionAttackOptions>;
  executeTeamAfflictionAttack(
    encounterId: string,
    input: ExecuteEncounterTeamAfflictionInput,
    gmTurnVersion?: number,
  ): Promise<EncounterTeamAfflictionAttackExecution>;
  listWeakenAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterWeakenAttackOptions>;
  executeWeakenAttack(
    encounterId: string,
    input: ExecuteEncounterWeakenInput,
    gmTurnVersion?: number,
  ): Promise<EncounterWeakenAttackExecution>;
}

function assertNonEmptyString(value: unknown, message: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
  return value.trim();
}

function assertFiniteInteger(value: unknown, message: string): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    !Number.isInteger(value)
  ) {
    throw new Error(message);
  }
  return value;
}

export function isCharacterEncounterParticipantDraft(
  participant: EncounterParticipantDraft,
): participant is CharacterEncounterParticipantDraft {
  return "characterId" in participant && participant.characterId !== undefined;
}

export function getEncounterCharacterLabel(
  character: CharacterDocument,
): string {
  const heroName = character.identity.heroName.trim();
  if (heroName) return heroName;
  const name = character.identity.name.trim();
  if (name) return name;
  return "Personagem";
}

function cloneVehicleProfile(
  profile: EquipmentVehicleProfile,
): EquipmentVehicleProfile {
  return {
    ...profile,
    speed: profile.speed.map((movement) => ({ ...movement })),
    ...(profile.construction === undefined ? {} : { construction: structuredClone(profile.construction) }),
    ...(profile.features === undefined
      ? {}
      : { features: [...profile.features] }),
  };
}

function getVehicleProfileViolation(asset: unknown): string | undefined {
  return getCharacterAssetOperationalProfileViolations(asset, "asset").find(
    (violation) => violation.severity === "error",
  )?.message;
}

function hasStructuredVehicleBudget(character: Pick<CharacterDocument, "assets"> & Partial<Pick<CharacterDocument, "advantages">>) {
  return calculateEquipmentPointBreakdown(character.advantages ?? [], character.assets ?? []).remaining >= 0;
}

export function getEncounterVehicleOptions(
  character: Pick<CharacterDocument, "assets"> & Partial<Pick<CharacterDocument, "advantages">>,
  context?: { campaignFunded: true },
): EncounterVehicleOption[] {
  return (character.assets ?? []).flatMap((asset) => {
    if (
      !asset.id.trim() ||
      !asset.name.trim() ||
      asset.kind !== "equipment" ||
      asset.profile?.kind !== "vehicle"
    ) {
      return [];
    }
    if (getVehicleProfileViolation(asset) !== undefined || (asset.profile.construction && !context?.campaignFunded && !hasStructuredVehicleBudget(character)))
      return [];
    if (
      asset.alternateVehicle !== undefined &&
      getAlternateVehicleGroup(character.assets ?? [], asset.id) === undefined
    ) {
      return [];
    }
    return [
      {
        id: asset.id,
        label: asset.name.trim(),
        profile: cloneVehicleProfile(asset.profile),
      },
    ];
  });
}

function resolveVehicleAttachment(
  character: CharacterDocument,
  vehicleAssetId: string | undefined,
  campaignFunded: boolean,
):
  | Pick<
      ResolvedEncounterParticipant,
      "vehicleAssetId" | "vehicleLabel" | "vehicleProfile" | "vehicleOperator"
    >
  | undefined {
  if (vehicleAssetId === undefined) return undefined;
  const normalizedAssetId = assertNonEmptyString(
    vehicleAssetId,
    "o veículo exige um ativo estável",
  );
  const asset = character.assets?.find(
    (candidate) => candidate.id === normalizedAssetId,
  );
  if (!asset) {
    throw new Error("o veículo selecionado não pertence à ficha");
  }
  if (asset.kind !== "equipment" || asset.profile?.kind !== "vehicle") {
    throw new Error("o ativo selecionado não é um veículo de Equipment");
  }
  if (
    asset.alternateVehicle !== undefined &&
    getAlternateVehicleGroup(character.assets ?? [], asset.id) === undefined
  ) {
    throw new Error("o veículo pertence a um grupo alternativo inválido");
  }
  const violation = getVehicleProfileViolation(asset);
  if (asset.profile.construction && !campaignFunded && !hasStructuredVehicleBudget(character))
    throw new Error("O veículo estruturado precisa caber no saldo de PE da ficha.");
  if (violation !== undefined) {
    throw new Error(`o perfil do veículo é inválido: ${violation}`);
  }
  const label = assertNonEmptyString(
    asset.name,
    "o veículo exige um nome não vazio",
  );
  return {
    vehicleAssetId: asset.id,
    vehicleLabel: label,
    vehicleProfile: cloneVehicleProfile(asset.profile),
  };
}

function resolveVehicleOperatorSnapshot(
  character: CharacterDocument,
): EncounterVehicleOperatorSnapshot | undefined {
  const vehicleSkill = character.skills.find(
    (skill) => skill.id === "VEICULOS",
  );
  const dexterity = character.attributes.find(
    (attribute) => attribute.id === "DES",
  );
  return vehicleSkill === undefined || dexterity === undefined
    ? undefined
    : { skill: { ...vehicleSkill }, attribute: { ...dexterity } };
}

function getEncounterProfileImage(
  character: CharacterDocument,
): string | undefined {
  const value = character.identity.profileImage?.trim();
  if (!value) return undefined;

  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:"
      ? value
      : undefined;
  } catch {
    return undefined;
  }
}

function getCharacterAttributeValue(
  character: CharacterDocument,
  attributeId: "AGI" | "PRO",
): number {
  const attribute = character.attributes.find(
    (candidate) => candidate.id === attributeId,
  );
  if (!attribute) {
    throw new Error(`a ficha não possui o atributo ${attributeId}`);
  }
  return assertFiniteInteger(
    attribute.value,
    `o atributo ${attributeId} da ficha deve ser um número inteiro`,
  );
}

function getImprovedInitiativeRanks(character: CharacterDocument): number {
  let total = 0;
  for (const advantage of character.advantages) {
    if (advantage.advantageId !== "iniciativa_aprimorada") continue;
    const ranks = assertFiniteInteger(
      advantage.ranks,
      "as graduações de Iniciativa Aprimorada devem ser inteiras",
    );
    if (ranks < 0) {
      throw new Error(
        "as graduações de Iniciativa Aprimorada não podem ser negativas",
      );
    }
    total += ranks;
  }
  return total;
}

function defaultInitiativeRoller(): number {
  return Math.floor(Math.random() * 20) + 1;
}

export async function resolveEncounterParticipantDrafts(
  participants: readonly EncounterParticipantDraft[],
  characterResolver?: EncounterCharacterResolver,
  roller: InitiativeRoller = defaultInitiativeRoller,
  campaignVehicleResolver?: EncounterCampaignVehicleResolver,
  authorizeNpc?: (
    campaignId: string,
    userId: string,
    characterId: string,
  ) => Promise<void>,
): Promise<ResolvedEncounterParticipant[]> {
  const resolvedByIndex: Array<ResolvedEncounterParticipant | undefined> =
    new Array(participants.length);
  const participantIds = new Set<string>();
  const characterEntries: Array<{
    index: number;
    participantId: string;
    userId: string;
    characterId: string;
    label: string;
    npcCampaignId?: string;
    profileImage?: string;
    vehicleAssetId?: string;
    vehicleLabel?: string;
    vehicleProfile?: EquipmentVehicleProfile;
    vehicleOperator?: EncounterVehicleOperatorSnapshot;
    vehicleCampaignContext?: EncounterVehicleCampaignContext;
    initiativeProfile: InitiativeProfile;
    canSeizeInitiative: boolean;
    canAvoidSurpriseVulnerability: boolean;
    standUpProfile?: EncounterStandUpProfile;
    canStandUpInstantly: boolean;
    sessionRegistration: EncounterSessionRegistration;
  }> = [];

  let npcCampaignId: string | undefined;
  for (let index = 0; index < participants.length; index += 1) {
    const participant = participants[index];
    if (participant.kind === "object") {
      const participantId = assertNonEmptyString(
        participant.participantId,
        "o objeto exige um identificador estável",
      );
      if (participantIds.has(participantId)) {
        throw new Error("os participantes devem ser únicos");
      }
      participantIds.add(participantId);
      resolvedByIndex[index] = {
        kind: "object",
        participantId,
        label: assertNonEmptyString(
          participant.label,
          "o objeto exige um nome",
        ),
        initiative: assertFiniteInteger(
          participant.initiative,
          "a iniciativa do objeto deve ser um número inteiro",
        ),
        objectProfile: participant.objectProfile,
        ...(participant.heldByParticipantId === undefined
          ? {}
          : { heldByParticipantId: participant.heldByParticipantId }),
        ...(participant.objectAttachment === undefined
          ? {}
          : { objectAttachment: participant.objectAttachment }),
        ...(participant.tiebreaker === undefined
          ? {}
          : {
              tiebreaker: assertFiniteInteger(
                participant.tiebreaker,
                "o desempate do objeto deve ser um número inteiro",
              ),
            }),
        sessionRegistration: createInanimateObjectEncounterSessionRegistration(
          participantId,
          participant.objectProfile,
        ),
      };
      continue;
    }
    const userId = assertNonEmptyString(
      participant.userId,
      "o participante exige um usuário",
    );
    if (!isCharacterEncounterParticipantDraft(participant)) {
      if (participantIds.has(userId)) {
        throw new Error("os participantes devem ser únicos");
      }
      participantIds.add(userId);
      resolvedByIndex[index] = {
        userId,
        label: assertNonEmptyString(
          participant.label,
          "o participante exige um nome",
        ),
        initiative: assertFiniteInteger(
          participant.initiative,
          "a iniciativa do participante deve ser um número inteiro",
        ),
        ...(participant.tiebreaker === undefined
          ? {}
          : {
              tiebreaker: assertFiniteInteger(
                participant.tiebreaker,
                "o desempate do participante deve ser um número inteiro",
              ),
            }),
      };
      continue;
    }

    if (!characterResolver) {
      throw new Error(
        "a criação com ficha exige um resolvedor de personagem confiável",
      );
    }

    const characterId = assertNonEmptyString(
      participant.characterId,
      "o participante exige uma ficha",
    );
    const participantId = getResolvedEncounterParticipantId({
      userId,
      characterId,
    });
    if (participantIds.has(participantId)) {
      throw new Error("os participantes devem ser únicos");
    }
    participantIds.add(participantId);
    if (participant.npcCampaignId !== undefined) {
      const campaignId = assertNonEmptyString(
        participant.npcCampaignId,
        "campanha do NPC é obrigatória",
      );
      if (!authorizeNpc)
        throw new Error("a criação de NPC exige autorização da campanha");
      if (npcCampaignId !== undefined && npcCampaignId !== campaignId) {
        throw new Error("Selecione NPCs de uma única campanha por encontro.");
      }
      npcCampaignId = campaignId;
      await authorizeNpc(campaignId, userId, characterId);
    }
    const character = await characterResolver(userId, characterId);
    if (
      !character ||
      character.id !== characterId ||
      character.userId !== userId
    ) {
      throw new Error(
        "a ficha selecionada não pôde ser resolvida para o usuário",
      );
    }

    const agility = getCharacterAttributeValue(character, "AGI");
    const awareness = getCharacterAttributeValue(character, "PRO");
    const defenses = projectCharacterDefenses({
      attributes: character.attributes,
      defenses: character.defenses,
    });
    const dodge = assertFiniteInteger(
      defenses.esquiva.total,
      "a Esquiva da ficha deve resultar em um número inteiro",
    );
    const initiativeProfile: InitiativeProfile = {
      id: participantId,
      agility,
      dodge,
      awareness,
      improvedInitiativeRanks: getImprovedInitiativeRanks(character),
      // Persisted powers do not yet expose an unambiguous initiative modifier
      // contract. Do not infer one from names or incidental power structure.
      powerModifier: 0,
    };
    const canSeizeInitiative =
      participant.npcCampaignId === undefined &&
      character.advantages.some(
        (advantage) => advantage.advantageId === "tomar_iniciativa",
      );
    const acrobaticsSkill = character.skills.find(
      (skill) => skill.id === "ACRO",
    );
    const acrobaticsRanks = assertFiniteInteger(
      acrobaticsSkill?.value ?? 0,
      "as graduações de Acrobacia devem ser um número inteiro",
    );
    const standUpProfile: EncounterStandUpProfile | undefined =
      acrobaticsRanks > 0
        ? {
            agility,
            acrobatics: {
              ranks: acrobaticsRanks,
              ...(acrobaticsSkill?.others === undefined
                ? {}
                : {
                    otherBonus: assertFiniteInteger(
                      acrobaticsSkill.others,
                      "o bônus de Acrobacia deve ser um número inteiro",
                    ),
                  }),
            },
          }
        : undefined;
    const canStandUpInstantly = character.advantages.some(
      (advantage) => advantage.advantageId === "levantar_instantaneamente",
    );
    const profileImage = getEncounterProfileImage(character);
    let vehicleCharacter = character;
    let vehicleCampaignContext: EncounterVehicleCampaignContext | undefined;
    if (participant.vehicleCampaignId !== undefined) {
      const campaignId = assertNonEmptyString(
        participant.vehicleCampaignId,
        "a campanha do veículo deve ter um identificador",
      );
      if (participant.vehicleAssetId === undefined) {
        throw new Error("a seleção de campanha exige um veículo");
      }
      if (!campaignVehicleResolver) {
        throw new Error("o veículo da campanha exige uma resolução autorizada");
      }
      const snapshot = await campaignVehicleResolver(
        campaignId,
        participant.vehicleAssetId,
        { userId, characterId },
      );
      if (!snapshot) {
        throw new Error(
          "o veículo não está disponível para este operador e campanha",
        );
      }
      if (
        snapshot.context.campaignId !== campaignId ||
        snapshot.ownerCharacter.userId !== snapshot.context.owner.userId ||
        snapshot.ownerCharacter.id !== snapshot.context.owner.characterId
      ) {
        throw new Error("o registro do veículo da campanha está inconsistente");
      }
      vehicleCharacter = snapshot.ownerCharacter;
      vehicleCampaignContext = snapshot.context;
    }
    const vehicle = resolveVehicleAttachment(
      vehicleCharacter,
      participant.vehicleAssetId,
      vehicleCampaignContext !== undefined,
    );
    const vehicleOperator = resolveVehicleOperatorSnapshot(character);

    characterEntries.push({
      index,
      participantId,
      userId,
      characterId,
      ...(participant.npcCampaignId === undefined
        ? {}
        : { npcCampaignId: participant.npcCampaignId }),
      label: getEncounterCharacterLabel(character),
      ...(profileImage === undefined ? {} : { profileImage }),
      ...(vehicle === undefined ? {} : vehicle),
      ...(vehicleOperator === undefined ? {} : { vehicleOperator }),
      ...(vehicleCampaignContext === undefined
        ? {}
        : { vehicleCampaignContext }),
      initiativeProfile,
      canSeizeInitiative,
      canAvoidSurpriseVulnerability: character.advantages.some(
        (advantage) => advantage.advantageId === "esquiva_sobrenatural" && advantage.ranks === 1,
      ),
      ...(standUpProfile === undefined ? {} : { standUpProfile }),
      canStandUpInstantly,
      sessionRegistration: createCharacterEncounterSessionRegistration(
        participantId,
        character,
      ),
    });
  }

  const deferInitiativeChecks = characterEntries.some(
    (entry) => entry.canSeizeInitiative,
  );
  const initiativeById = new Map<string, InitiativeResolvedParticipant>();
  if (!deferInitiativeChecks) {
    const checks = characterEntries.map((entry) =>
      resolveInitiativeCheck(entry.initiativeProfile, roller),
    );
    for (const resolved of resolveInitiativeTies(checks, roller)) {
      initiativeById.set(resolved.id, resolved);
    }
  }

  for (const entry of characterEntries) {
    const initiative = initiativeById.get(entry.participantId);
    if (!deferInitiativeChecks && !initiative) {
      throw new Error("não foi possível resolver a iniciativa do participante");
    }
    resolvedByIndex[entry.index] = {
      userId: entry.userId,
      characterId: entry.characterId,
      ...(entry.npcCampaignId === undefined
        ? {}
        : { npcCampaignId: entry.npcCampaignId }),
      label: entry.label,
      ...(entry.profileImage === undefined
        ? {}
        : { profileImage: entry.profileImage }),
      ...(entry.vehicleAssetId === undefined
        ? {}
        : {
            vehicleAssetId: entry.vehicleAssetId,
            vehicleLabel: entry.vehicleLabel,
            vehicleProfile: entry.vehicleProfile,
          }),
      ...(entry.vehicleOperator === undefined
        ? {}
        : { vehicleOperator: entry.vehicleOperator }),
      ...(entry.vehicleCampaignContext === undefined
        ? {}
        : { vehicleCampaignContext: entry.vehicleCampaignContext }),
      initiative: initiative?.initiative ?? 0,
      ...(deferInitiativeChecks
        ? { initiativeProfile: entry.initiativeProfile }
        : { initiativeTieBreak: initiative!.initiativeTieBreak }),
      ...(entry.canSeizeInitiative ? { canSeizeInitiative: true } : {}),
      ...(entry.canAvoidSurpriseVulnerability ? { canAvoidSurpriseVulnerability: true } : {}),
      ...(entry.standUpProfile === undefined
        ? {}
        : { standUpProfile: entry.standUpProfile }),
      ...(entry.canStandUpInstantly ? { canStandUpInstantly: true } : {}),
      sessionRegistration: entry.sessionRegistration,
    };
  }

  return resolvedByIndex.map((participant) => {
    if (!participant) {
      throw new Error("não foi possível resolver o participante do encontro");
    }
    return participant;
  });
}

export function createPublishedEncounterState(
  encounterId: string,
  participants: readonly ResolvedEncounterParticipant[],
  prepareInitiative = false,
): EncounterState {
  if (participants.length === 0) {
    throw new Error("o encontro exige ao menos um participante");
  }

  const participantIds = new Set<string>();
  let state = createEncounterState(encounterId);

  for (const participant of participants) {
    if (participant.kind === "object") {
      if (participant.userId !== undefined) {
        throw new Error("um objeto não pode ter um usuário proprietário");
      }
      if (participant.objectProfile === undefined) {
        throw new Error("o objeto exige um perfil de material");
      }
    }
    if (participant.kind !== "object" && !participant.userId?.trim()) {
      throw new Error("o participante exige um usuário");
    }
    if (participant.vehicleAssetId !== undefined) {
      if (
        participant.kind === "object" ||
        participant.characterId === undefined
      ) {
        throw new Error("um veículo exige um participante com ficha vinculada");
      }
      if (
        participant.vehicleLabel === undefined ||
        participant.vehicleProfile === undefined
      ) {
        throw new Error("o veículo exige um rótulo e um perfil congelados");
      }
    }
    if (
      participant.vehicleLabel !== undefined ||
      participant.vehicleProfile !== undefined
    ) {
      if (participant.vehicleAssetId === undefined) {
        throw new Error("o perfil do veículo exige um ativo vinculado");
      }
    }
    if (!participant.label.trim()) {
      throw new Error("o participante exige um nome");
    }
    const participantId = getResolvedEncounterParticipantId(participant);
    if (participantIds.has(participantId)) {
      throw new Error("os participantes devem ser únicos");
    }

    participantIds.add(participantId);
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id: participantId,
        label: participant.label.trim(),
        initiative: participant.initiative,
        sizeRank: getEffectiveCharacterSizeRank(participant.sizeRank),
        ...(participant.kind === "object" ? { kind: "object" as const } : {}),
        ...(participant.npcCampaignId === undefined
          ? {}
          : { npcCampaignId: participant.npcCampaignId }),
        ...(participant.characterId === undefined
          ? {}
          : { characterId: participant.characterId }),
        ...(participant.characterId === undefined
          ? {}
          : { userId: participant.userId }),
        ...(participant.profileImage === undefined
          ? {}
          : { profileImage: participant.profileImage }),
        ...(participant.vehicleAssetId === undefined
          ? {}
          : {
              vehicleAssetId: participant.vehicleAssetId,
              vehicleLabel: participant.vehicleLabel,
              vehicleProfile: participant.vehicleProfile,
            }),
        ...(participant.vehicleOperator === undefined
          ? {}
          : { vehicleOperator: participant.vehicleOperator }),
        ...(participant.vehicleCampaignContext === undefined
          ? {}
          : { vehicleCampaignContext: participant.vehicleCampaignContext }),
        ...(participant.initiativeProfile === undefined
          ? {}
          : { initiativeProfile: participant.initiativeProfile }),
        ...(participant.canSeizeInitiative === undefined
          ? {}
          : { canSeizeInitiative: participant.canSeizeInitiative }),
        ...(participant.canAvoidSurpriseVulnerability === true
          ? { canAvoidSurpriseVulnerability: true }
          : {}),
        ...(participant.standUpProfile === undefined
          ? {}
          : { standUpProfile: participant.standUpProfile }),
        ...(participant.canStandUpInstantly === undefined
          ? {}
          : { canStandUpInstantly: participant.canStandUpInstantly }),
        ...(participant.initiativeTieBreak === undefined
          ? {}
          : { initiativeTieBreak: participant.initiativeTieBreak }),
        ...(participant.tiebreaker === undefined
          ? {}
          : { tiebreaker: participant.tiebreaker }),
        ...(participant.heldByParticipantId === undefined
          ? {}
          : { heldByParticipantId: participant.heldByParticipantId }),
        ...(participant.objectAttachment === undefined
          ? {}
          : { objectAttachment: participant.objectAttachment }),
      },
    }).state;
  }

  for (const participant of participants) {
    if (
      participant.kind !== "object" ||
      participant.heldByParticipantId === undefined
    ) {
      continue;
    }
    const objectId = getResolvedEncounterParticipantId(participant);
    const holder = state.participants[participant.heldByParticipantId];
    if (holder === undefined) {
      throw new Error("o portador do objeto não pertence ao encontro");
    }
    if (holder.kind === "object") {
      throw new Error("o portador do objeto deve ser um personagem");
    }
    if (holder.characterId === undefined) {
      throw new Error("o portador do objeto exige uma ficha vinculada");
    }
    if (holder.id === objectId) {
      throw new Error("o objeto não pode ser portado por si mesmo");
    }
  }

  return prepareInitiative || participants.some(
    (participant) => participant.canSeizeInitiative === true,
  )
    ? state
    : applyEncounterEvent(state, { type: "start-encounter" }).state;
}

export function assertEncounterTitle(title: string): string {
  const normalized = title.trim();
  if (!normalized) throw new Error("o encontro exige um título");
  return normalized;
}

function cloneEncounterDocument<T>(value: T): T {
  if (typeof structuredClone === "function") return structuredClone(value);
  return JSON.parse(JSON.stringify(value)) as T;
}

export function duplicateEncounterDocument(
  source: EncounterDocument,
  id: string,
  input: DuplicateEncounterInput,
  now = new Date(),
): EncounterDocument {
  const duplicate = cloneEncounterDocument(source);
  // A new encounter is not a member of the original adventure.
  delete duplicate.state.standaloneAdventure;
  const title = assertEncounterTitle(input.title);

  return {
    ...duplicate,
    id,
    title,
    participantUserIds: [...duplicate.participantUserIds],
    ...(source.tabletop ? { tabletop: true as const } : {}),
    state: {
      ...duplicate.state,
      id,
      ...(duplicate.state.concentrationAfflictions === undefined ? {} : {
        concentrationAfflictions: duplicate.state.concentrationAfflictions.map((record) => ({
          ...record, encounterId: id,
        })),
      }),
      ...(duplicate.state.concentrationWeakens === undefined ? {} : {
        concentrationWeakens: duplicate.state.concentrationWeakens.map((record) =>
          createConcentrationWeakenRecord(id, record.lastMaintainedRound, record.request, record.maintenanceGroupId)),
      }),
      ...(duplicate.state.nullifySuppressions === undefined ? {} : {
        nullifySuppressions: duplicate.state.nullifySuppressions.map((entry) =>
          createNullifySuppression(entry.targetPowerId, entry.targetPowerLabel, { ...entry.token, encounterId: id })),
      }),
    },
    status: "active",
    version: 1,
    createdAt: now,
    updatedAt: now,
    naturalDamageRecoveryLedger: {},
  };
}

export function createEncounterDocument(
  input: {
    title: string;
    participants: readonly ResolvedEncounterParticipant[];
    prepareInitiative?: boolean;
    tabletop?: true;
    hiddenFromOtherAdmins?: true;
  },
  id: string,
  adminId: string,
  now = new Date(),
): EncounterDocument {
  const title = assertEncounterTitle(input.title);
  const isEmptyTabletop = input.tabletop === true && input.participants.length === 0;
  const state = isEmptyTabletop
    ? createEncounterState(id)
    : createPublishedEncounterState(id, input.participants, input.tabletop || input.prepareInitiative);
  const participantUserIds = [
    ...new Set(
      input.participants.flatMap((participant) =>
        participant.userId === undefined ? [] : [participant.userId],
      ),
    ),
  ];
  let session = isEmptyTabletop ? createSessionState() : createEncounterSession(
    input.participants.map((participant) => ({
      participantId: getResolvedEncounterParticipantId(participant),
      ...(participant.sessionRegistration !== undefined
        ? { registration: participant.sessionRegistration }
        : participant.kind === "object" &&
            participant.objectProfile !== undefined
          ? {
              registration: createInanimateObjectEncounterSessionRegistration(
                getResolvedEncounterParticipantId(participant),
                participant.objectProfile,
              ),
            }
          : {}),
    })),
  );
  for (const participant of input.participants) {
    if (participant.npcCampaignId !== undefined) {
      // The starting Hero Point belongs to the player's hero, not a GM NPC.
      const participantId = getResolvedEncounterParticipantId(participant);
      session = {
        ...session,
        participants: {
          ...session.participants,
          [participantId]: {
            ...session.participants[participantId],
            heroPoints: 0,
          },
        },
      };
    }
    if (
      participant.kind === "object" ||
      participant.vehicleAssetId === undefined
    ) {
      continue;
    }
    session = applySessionEvent(session, {
      type: "grant-equipment-on-hand",
      participantId: getResolvedEncounterParticipantId(participant),
      assetId: participant.vehicleAssetId,
    }).state;
  }

  return {
    id,
    adminId,
    title,
    participantUserIds,
    ...(input.tabletop === true ? { tabletop: true as const } : {}),
    ...(input.tabletop === true && input.hiddenFromOtherAdmins === true ? { hiddenFromOtherAdmins: true as const } : {}),
    state,
    session,
    status: "active",
    version: 1,
    createdAt: now,
    updatedAt: now,
  };
}

export { assertEncounterCreationAuthorized };
