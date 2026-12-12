import type { SecondChanceApproval } from "./second-chance-approvals";
import type { PerceptionAreaReceipt } from "./perception-area-receipt";
import type { StaticArraySelection } from "../../power-uses/domain/static-alternate-effects";
import type { NullifySuppression } from "../../power-uses/domain/nullify-suppression-ledger";
import type { ConcentrationWeakenRecord } from "../../power-uses/domain/concentration-weaken-ledger";
import type { ElevatedAreaReceipt } from "../../encounter-session-state/application/elevated-nullify-cylinder";
import type { ElevatedCloudReview } from "../../encounter-session-state/application/elevated-cloud-review";
import type {
  InterposeAlly,
  InterposeWindow,
} from "../../encounter-session-state/application/interpose-damage";
import type { DynamicAllocationRecord } from "../../power-uses/domain/dynamic-alternate-effects";
import type { InitiativeProfile, InitiativeTieBreak } from "./initiative";
import type {
  SecondaryEffectSchedule,
  SecondaryEffectScheduleState,
} from "../../power-uses/domain/secondary-effect-schedule";
import type {
  ProgressiveAfflictionSchedule,
  ProgressiveAfflictionScheduleState,
} from "../../power-uses/domain/progressive-affliction-schedule";
import type {
  AfflictionRecoverySchedule,
  AfflictionRecoveryScheduleState,
} from "../../power-uses/domain/affliction-recovery-schedule";
import type {
  ProgressivePowerWeakenSchedule,
  ProgressivePowerWeakenScheduleState,
} from "../../power-uses/domain/progressive-weaken-schedule";
import type {
  ProgressiveSimultaneousWeakenSchedule,
  ProgressiveSimultaneousWeakenScheduleState,
} from "../../power-uses/domain/progressive-simultaneous-weaken-schedule";
import type {
  HomingAttackSchedule,
  HomingAttackScheduleState,
} from "../../power-uses/domain/homing-attack-schedule";
import type {
  HomingMultiTargetDamageSchedule,
  HomingMultiTargetDamageScheduleState,
} from "../../power-uses/domain/homing-multi-target-damage-schedule";
import type {
  HomingMultiTargetAfflictionSchedule,
  HomingMultiTargetAfflictionScheduleState,
} from "../../power-uses/domain/homing-multi-target-affliction-schedule";
import type {
  HomingMultiTargetWeakenSchedule,
  HomingMultiTargetWeakenScheduleState,
} from "../../power-uses/domain/homing-multi-target-weaken-schedule";
import type {
  HomingMultiTargetScheduleEntry,
  HomingMultiTargetScheduleState,
} from "../../power-uses/domain/homing-multi-target-schedule";
import type { HomingLockBreakObservation } from "../../power-uses/domain/homing-lock";
import type { PowerConcentrationAffliction } from "../../power-uses/domain/execute-concentration-power-affliction";
import type {
  CloudAreaResolutionRecord,
  CloudAreaSchedule,
  CloudAreaScheduleState,
} from "../../power-uses/domain/cloud-area-schedule";
import type { CharacterSizeRank } from "./character-size";
import type {
  EquipmentVehicleMovementMode,
  EquipmentVehicleProfile,
} from "../../character-assets";
import type { ResolutionResult } from "../../check-resolution";
import type { Attribute, Skill } from "@/lib/types/character";

export type {
  CloudAreaResolutionRecord,
  CloudAreaSchedule,
  CloudAreaScheduleState,
} from "../../power-uses/domain/cloud-area-schedule";

export type DirectAttackCover = "none" | "partial" | "heavy" | "complete";
export type DirectAttackConcealment = "none" | "partial" | "known-location" | "unknown-location";

export interface DirectAttackVisibility {
  attackerId: string;
  targetId: string;
  attackerPosition: EncounterPosition;
  targetPosition: EncounterPosition;
  cover: DirectAttackCover;
  concealment: DirectAttackConcealment;
}

export interface EncounterPosition {
  /** X coordinate in integer feet on the encounter plane. */
  x: number;
  /** Y coordinate in integer feet on the encounter plane. */
  y: number;
}

export type VehicleManeuverId =
  | "easy-turn"
  | "sudden-reverse-or-dodge"
  | "tight-turn"
  | "bootlegger-reverse-loop-barrel-roll"
  | "high-speed-jump-or-obstacles";

export interface EncounterVehicleOperatorSnapshot {
  skill: Skill;
  attribute: Attribute;
}

export interface EncounterVehicleAutomaticFailure {
  requiredAbilityId: string;
  outcome: "failure";
  explanation: string;
}

interface EncounterVehicleManeuverResolutionBase {
  participantId: string;
  maneuverId: VehicleManeuverId;
  mode: EquipmentVehicleMovementMode;
  from: EncounterPosition;
  destination: EncounterPosition;
}

export type EncounterVehicleManeuverResolution =
  | (EncounterVehicleManeuverResolutionBase & {
      moved: boolean;
      outcome: "success" | "failure";
      check: ResolutionResult;
      automaticFailure?: never;
    })
  | (EncounterVehicleManeuverResolutionBase & {
      moved: false;
      outcome: "failure";
      check?: never;
      automaticFailure: EncounterVehicleAutomaticFailure;
    });

interface EncounterVehiclePursuitSideCheckBase {
  participantId: string;
  participantLabel: string;
  vehicleLabel: string;
}

export type EncounterVehiclePursuitSideCheck =
  | (EncounterVehiclePursuitSideCheckBase & {
      /** Missing on legacy numeric records. */
      kind?: "resolved";
      d20: number;
      modifierTotal: number;
      total: number;
      modifiers: readonly { label: string; value: number }[];
    })
  | (EncounterVehiclePursuitSideCheckBase & {
      kind: "automatic-failure";
      requiredAbilityId: string;
      outcome: "failure";
      explanation: string;
      d20?: never;
      modifierTotal?: never;
      total?: never;
      modifiers?: never;
    })
  | (EncounterVehiclePursuitSideCheckBase & {
      kind: "not-rolled";
      d20?: never;
      modifierTotal?: never;
      total?: never;
      modifiers?: never;
    });

export interface EncounterVehiclePursuitResolution {
  pursuerParticipantId: string;
  pursuedParticipantId: string;
  outcome: "caught" | "escaped" | "unresolved";
  winner: "pursuer" | "pursued" | "none";
  pursuer: EncounterVehiclePursuitSideCheck;
  pursued: EncounterVehiclePursuitSideCheck;
  tieBreak?: { d20: number; winner: "pursuer" | "pursued" };
}

export interface EncounterShapeableCell {
  /** X coordinate of a one-cubic-foot Shapeable cell. */
  x: number;
  /** Y coordinate of a one-cubic-foot Shapeable cell. */
  y: number;
  /** Z elevation of a one-cubic-foot Shapeable cell. */
  z: number;
}

export interface EncounterLineOfEffectBlocker {
  /** Stable administrator-defined identifier for a solid blocking segment. */
  id: string;
  /** First endpoint in integer feet on the encounter plane. */
  start: EncounterPosition;
  /** Second endpoint in integer feet on the encounter plane. */
  end: EncounterPosition;
}

export interface EncounterPerceptionBlocker {
  /** Participant whose perception is blocked for the configured sense. */
  participantId: string;
  /** Exact textual sense selected for the Shape Perception effect. */
  sense: string;
}

export type EncounterVehicleControlMode = "attached" | "remote";

/** Frozen character values required by the Acrobatics stand-up option. */
export interface EncounterStandUpProfile {
  agility: number;
  acrobatics: {
    ranks: number;
    otherBonus?: number;
  };
}

export interface EncounterParticipant {
  id: string;
  /** Generic inanimate objects have no owning account or character sheet. */
  kind?: "object";
  /** Present for a campaign-linked NPC controlled by its GM. */
  npcCampaignId?: string;
  /** Character participant currently holding or wearing this object, when applicable. */
  /** Bearer of a held or worn object. Legacy records default to held. */
  heldByParticipantId?: string;
  /** Mass rank confirmed by the GM; absent when this object has not been weighed. */
  objectMassRank?: number;
  objectAttachment?: "held" | "worn";
  /** Owning account for new character-backed participants; absent in legacy state. */
  userId?: string;
  label: string;
  /** Optional visual snapshot from the selected character sheet. */
  profileImage?: string;
  initiative: number;
  /** Effective size rank used by the engine and projected by the map token. */
  sizeRank?: CharacterSizeRank;
  /** Optional spatial projection retained for legacy encounters when absent. */
  position?: EncounterPosition;
  positionLocked?: true;
  vehiclePositionLocked?: true;
  /** Character backing this participant. Absent on legacy encounters. */
  characterId?: string;
  /** Stable Equipment asset selected for the character's deployed vehicle. */
  vehicleAssetId?: string;
  /** Frozen source-asset label shown in encounter projections. */
  vehicleLabel?: string;
  /** Frozen operational profile of the selected vehicle. */
  vehicleProfile?: EquipmentVehicleProfile;
  /** Optional remote-control state; absent means legacy attached operation. */
  vehicleControlMode?: EncounterVehicleControlMode;
  /** Separate map position for a remotely controlled vehicle. */
  vehiclePosition?: EncounterPosition;
  /** Vehicle participant carrying this character during the encounter. */
  ridingVehicleParticipantId?: string;
  /** Frozen Vehicles skill and Dexterity used by dramatic maneuver checks. */
  vehicleOperator?: EncounterVehicleOperatorSnapshot;
  /** Frozen campaign ownership and custody context for a shared vehicle. */
  vehicleCampaignContext?: EncounterVehicleCampaignContext;
  /** Vehicle-only initiative slot; the operator's character is not deployed. */
  remoteCampaignVehicle?: {
    campaignId: string;
    registryAssetId: string;
    operatorUserId: string;
    operatorCharacterId: string;
  };
  /** Rule-faithful M&M tie-break profile. Absent on legacy encounters. */
  initiativeTieBreak?: InitiativeTieBreak;
  /** Frozen server-resolved initiative profile used when combat starts. */
  initiativeProfile?: InitiativeProfile;
  /** Server-resolved Seize Initiative eligibility; absent on legacy encounters. */
  canSeizeInitiative?: boolean;
  /** Frozen sheet advantage; removes Vulnerable only, never grants a surprise turn. */
  canAvoidSurpriseVulnerability?: boolean;
  /** Frozen trained Acrobatics profile; absent on legacy or untrained characters. */
  standUpProfile?: EncounterStandUpProfile;
  /** Server-resolved Instant Up eligibility; absent on legacy encounters. */
  canStandUpInstantly?: boolean;
  /** Owner elected Seize Initiative and spent its Hero Point. */
  seizeInitiativeUsed?: boolean;
  /** Power Attack tradeoff that remains active until this participant's next turn. */
  powerAttackManeuver?: { penalty: number };
  readiedAction?: import("./ready-maneuver").EncounterReadyAction;
  grabHold?: import("./grab-maneuver").EncounterGrabHold;
  defending?: true;
  aimManeuver?: { startedRound: number; maintainedRound?: number };
  feintManeuver?: { targetId: string; expiresAfterRound: number };
  /** This participant went first automatically without an initiative check. */
  initiativeCheckSkipped?: boolean;
  /** Present on the scene, but not enrolled in the current combat. */
  sceneOnly?: true;
  /** Previously enrolled in this combat; resume the same initiative slot without a new roll. */
  combatWithdrawn?: { round: number };
  /** Legacy generic tie-breaker retained for persisted encounter compatibility. */
  tiebreaker?: number;
}

export interface EncounterVehicleCampaignContext {
  campaignId: string;
  campaignName: string;
  owner: { userId: string; characterId: string; label: string };
  custody:
    | { kind: "campaign-storage" }
    | { kind: "member"; userId: string; characterId: string; label: string };
}

export type EncounterActionType =
  | "standard"
  | "move"
  | "full"
  | "free"
  | "reaction";

export type EncounterActionNature = "physical" | "mental";

export interface EncounterReactionTrigger {
  id: string;
  kind: string;
  participantId: string;
  sourceParticipantId?: string;
}

export type EncounterReactionDispatchStatus =
  | "pending"
  | "claimed"
  | "completed";

export interface EncounterReactionDispatch {
  id: string;
  triggerId: string;
  actorId: string;
  powerId: string;
  effectId: string;
  priority?: number;
  status?: EncounterReactionDispatchStatus;
  claimId?: string;
  execution?: EncounterReactionDispatchExecution;
}

export interface EncounterReactionDispatchClaim {
  dispatchId: string;
  actorId: string;
  claimId: string;
}

export interface EncounterReactionDispatchSuccessfulExecution {
  dispatchId: string;
  executionId: string;
  claimId: string;
  outcome: "succeeded";
  kind: "attack" | "saving-throw";
  powerId: string;
  effectId: string;
  resolutionOutcome: string;
}

export interface EncounterReactionDispatchFailedExecution {
  dispatchId: string;
  executionId: string;
  claimId: string;
  outcome: "failed";
  message: string;
}

export type EncounterReactionDispatchExecution =
  | EncounterReactionDispatchSuccessfulExecution
  | EncounterReactionDispatchFailedExecution;

export interface EncounterReactionDispatchRelease {
  dispatchId: string;
  claimId: string;
  execution?: EncounterReactionDispatchFailedExecution;
}

export interface EncounterReactionDispatchSelectionWindow {
  triggerIds: readonly string[];
}

export type EncounterActionConversion = {
  from: "standard";
  to: "move";
};

export type EncounterGrantableActionType = "standard" | "move";

export interface ActionBudget {
  standard: number;
  move: number;
  free: number;
}

export interface DelayedTurn {
  round: number;
  initiativeIndex: number;
}

export interface EncounterConstructAuthority {
  mode: "automaton" | "immobile-intellect";
  gmUserId: string;
  ownerParticipantId: string | null;
  lastOrder?: {
    issuedBy: string;
    text: string;
    actionCost: "move";
    interpretation: "literal" | "interpretive";
  };
}

export interface EncounterConstructControlAudit {
  participantId: string;
  actorUserId: string | null;
  round: number;
  authority: EncounterConstructAuthority;
  kind: "authority" | "order";
}

export interface EncounterDisarmOutcome {
  actorId: string;
  holderId: string;
  objectId: string;
  round: number;
  attackTotal: number;
  attackDifficulty: number;
  wasCounter?: true;
  weaponLabel?: string;
  attackRange?: "close" | "ranged";
  opposedDamage?: number;
  opposedStrength?: number;
  outcome: "miss" | "retained" | "dropped" | "caught";
}

export interface EncounterChargeResolution {
  movementMode?: "flight";
  actorId: string;
  targetId: string;
  from: EncounterPosition;
  to: EncounterPosition;
  round: number;
  outcome: "hit" | "miss";
}

export type EncounterAwareness = "ready" | "warned" | "surprised";
export type EncounterAwarenessSense = "vision" | "hearing" | "smell" | "touch" | "radio" | "mental" | "other";
export interface EncounterAwarenessChoice {
  participantId: string;
  status: EncounterAwareness;
  sense?: EncounterAwarenessSense;
}

export interface EncounterState {
  tabletopAssets?: import("./tabletop-scene-assets").TabletopSceneAssets;
  immortality?: import("@/modules/encounter-session-state/application/settle-encounter-immortality").EncounterImmortalityLedger;
  /** Optional standalone adventure binding. Inactive maps preserve their snapshots. */
  standaloneAdventure?: { id: string; paused: boolean };
  lastImposedAction?: import("@/modules/encounter-session-state/application/execute-scene-agency").SceneImposedReceipt;
  sceneTransformations?: Readonly<Record<string, import("@/modules/encounter-session-state/application/execute-scene-agency").SceneTransformation>>;
  lastFinishingAttack?: import("@/modules/encounter-session-state/application/execute-finishing-attack").FinishingAttackReceipt;
  lastSlam?: import("@/modules/encounter-session-state/application/execute-slam-attack").SlamAttackReceipt;
  verifiedMovementByParticipant?: Readonly<Record<string, { round: number; mode: string; fullSpeed: boolean; destination: EncounterPosition }>>;
  recoverUsedByParticipant?: Readonly<Record<string, import("@/modules/encounter-session-state/application/execute-encounter-recover").EncounterRecoverReceipt>>;
  /** Last round in which each participant actually finished a turn (not Delayed). */
  completedTurnRoundByParticipant?: Readonly<Record<string, number>>;
  /** Summoned roster tokens can be targeted immediately but act only on the following round. */
  retiredSceneSummons?: readonly import("@/modules/encounter-session-state/application/scene-summon-lifecycle").RetiredSceneSummon[];
  sceneSummons?: readonly import("@/modules/encounter-session-state/application/execute-scene-summon").SceneSummonSource[];
  pendingSceneSummonsById?: Readonly<Record<string, number>>;

  activeSceneEnvironment?: readonly import("@/modules/encounter-session-state/application/execute-scene-environment").ActiveSceneEnvironmentField[];
  reversibleAfflictions?: readonly import("@/modules/encounter-session-state/application/reverse-affliction").ReversibleAfflictionReceipt[];
  /** Exists only while the opening round is in progress. No private perception evidence. */
  surpriseRound?: Readonly<{ actingIds: readonly string[] }>;
  interposeAllies?: readonly InterposeAlly[];
  interposeWindow?: InterposeWindow;
  interposeUsedRound?: Readonly<Record<string, number>>;
  dynamicArrayHistory?: readonly DynamicAllocationRecord[];
  staticArraySelections?: readonly StaticArraySelection[];
  secondChanceApprovals?: readonly SecondChanceApproval[];
  lastCharge?: EncounterChargeResolution;
  moveBySequence?: import("./move-by").MoveBySequence;
  setUpFeints?: readonly import("./feint-maneuver").SetUpFeint[];
  redirectTricks?: readonly import("./redirect-trick").RedirectTrick[];
  /** Explicit GM classification; ordinary characters and unclassified NPCs are not minions. */
  minionParticipantIds?: readonly string[];
  roundMovement?: import("./takedown").RoundMovementLedger;
  takedownWindow?: import("./takedown").TakedownWindow;
  lastTakedown?: { actorId: string; targetId: string; round: number; outcome: "hit" | "miss"; incapacitated: boolean; waitingForInterpose?: true; nonMinionTarget?: true };
  redirectAttackWindow?: import("./redirect-trick").RedirectAttackWindow;
  lastRedirect?: {
    tricksterId: string; attackerId: string; targetId: string;
    round: number; outcome: "hit" | "miss"; attackTotal: number;
  };
  /** Latest treatment Revive; absent on legacy saves. */
  lastTreatmentRevive?: {
    actorId: string; targetId: string; conditionLabel: string; round: number;
    outcome: "revived" | "failed"; total?: number;
  };
  lastConnectedFavor?: import("@/modules/encounter-session-state/application/execute-connected-favor").ConnectedFavorReceipt;
  fascinationByActor?: Readonly<Record<string, import("@/modules/encounter-session-state/application/execute-fascinate").FascinatePerformance>>;
  lastFascinate?: import("@/modules/encounter-session-state/application/execute-fascinate").FascinateReceipt;
  lastHideInPlainSight?: import("@/modules/encounter-session-state/application/execute-hide-in-plain-sight").HideInPlainSightReceipt;
  lastSocialInteraction?: import("@/modules/encounter-session-state/application/resolve-social-interaction").SocialInteractionReceipt;
  benefitAdjudications?: readonly import("@/modules/encounter-session-state/application/adjudicate-benefit").BenefitAdjudication[];
  lastMeditativeTrance?: import("@/modules/encounter-session-state/application/execute-meditative-trance").TranceReceipt;
  lastWakeHearing?: import("@/modules/encounter-session-state/application/execute-wake-sleeper").WakeHearingReceipt;
  lastDaze?: import("@/modules/encounter-session-state/application/execute-daze").DazeReceipt;
  lastDisarm?: EncounterDisarmOutcome;
  defendedWeaponWindow?: import("./defended-weapon-window").DefendedWeaponWindow;
  lastWeaponDefenseReaction?: {
    defenderId: string;
    objectId: string;
    kind: "bind" | "break";
    outcome: string;
    round: number;
  };
  lastSceneObjectAttack?: {
    participantId: string;
    targetId: string;
    objectId: string;
    mode: "improvised-close" | "thrown-weapon" | "harmless-thrown";
    round: number;
    outcome: "hit" | "miss";
    attackTotal: number;
    damageRank: number;
  };
  lastAid?: {
    actorId: string;
    allyId: string;
    targetId: string;
    round: number;
    benefit: "attack" | "defense";
    bonus: 0 | 2 | 5;
    checkTotal: number;
  };
  lastTrip?: {
    actorId: string;
    targetId: string;
    round: number;
    outcome: "miss" | "tripped" | "resisted" | "counter-tripped";
    attackTotal: number;
    attackerSkill?: string;
    defenderSkill?: string;
  };
  pendingDisarmCounter?: {
    activeParticipantId?: string;
    attackerId: string;
    defenderId: string;
    weaponAssetId: string;
    weaponObjectId: string;
    round: number;
    allowedVersion: number;
  };
  lastReady?: {
    actorId: string;
    duringParticipantId: string;
    round: number;
    action: string;
    trigger: string;
    actionKind: import("./ready-maneuver").ReadyActionKind;
    destination?: EncounterPosition;
  };
  lastGrab?: {
    actorId: string;
    participantId?: string;
    round: number;
    fastDamage?: "grab-damage-immune" | "grab-damage-resisted" | "grab-damage-applied";
    outcome: "missed" | "holding" | "resisted" | "escaped" | "stayed" | "maintained" | "released" | "dragged" | "drag-resisted" | "grab-damage-immune" | "grab-damage-resisted" | "grab-damage-applied";
  };
  lastFeint?: {
    actorId: string;
    targetId: string;
    round: number;
    outcome: "blocked" | "failed" | "success";
    method?: "deception" | "agile-acrobatics" | "agile-ground" | "agile-flight" | "startle";
    opposeWith?: "ENGANACAO" | "INTUICAO" | "ACRO" | "INTIMIDACAO" | "VONTADE";
    setUpAllyIds?: readonly string[];
    redirectTrick?: true;
    backfired?: true;
    checkTotal?: number;
    resistanceTotal?: number;
    expiresAfterRound?: number;
  };
  constructAuthorityById?: Readonly<
    Record<string, EncounterConstructAuthority>
  >;
  constructControlHistory?: readonly EncounterConstructControlAudit[];
  id: string;
  started: boolean;
  round: number;
  /** Last scene-clock round before the current combat. Round labels start at one for each fight. */
  combatRoundOffset?: number;
  participants: Readonly<Record<string, EncounterParticipant>>;
  initiativeOrder: readonly string[];
  activeParticipantId: string | null;
  actionsByParticipant: Readonly<Record<string, ActionBudget>>;
  /** Last server-owned dramatic vehicle maneuver result, when one was resolved. */
  lastVehicleManeuver?: EncounterVehicleManeuverResolution;
  /** Latest completed opposed vehicle pursuit, when one has been resolved. */
  lastVehiclePursuit?: EncounterVehiclePursuitResolution;
  /** Optional for legacy encounters; absent is equivalent to no blockers. */
  directAttackVisibility?: readonly DirectAttackVisibility[];
  lineOfEffectBlockers?: readonly EncounterLineOfEffectBlocker[];
  /** Terrain zones explicitly confirmed by the encounter GM. */
  confirmedMovementZones?: readonly import("./confirmed-movement-terrain").ConfirmedMovementZone[];
  sustainedObjectEffects?: readonly import("../../power-uses/domain/sustained-object-effects").SustainedObjectEffect[];
  /** Optional for legacy encounters; absent is equivalent to no sensory blockers. */
  perceptionBlockers?: readonly EncounterPerceptionBlocker[];
  delayedTurnsByParticipant?: Readonly<Record<string, DelayedTurn>>;
  cureUseTurnByParticipant?: Readonly<Record<string, string>>;
  reactionTriggersById?: Readonly<Record<string, EncounterReactionTrigger>>;
  reactionDispatchesById?: Readonly<Record<string, EncounterReactionDispatch>>;
  homingAttackSchedule?: HomingAttackScheduleState;
  homingMultiTargetDamageSchedule?: HomingMultiTargetDamageScheduleState;
  homingMultiTargetAfflictionSchedule?: HomingMultiTargetAfflictionScheduleState;
  homingMultiTargetWeakenSchedule?: HomingMultiTargetWeakenScheduleState;
  secondaryEffectSchedule?: SecondaryEffectScheduleState;
  afflictionRecoverySchedule?: AfflictionRecoveryScheduleState;
  progressiveAfflictionSchedule?: ProgressiveAfflictionScheduleState;
  progressiveWeakenSchedule?: ProgressivePowerWeakenScheduleState;
  progressiveSimultaneousWeakenSchedule?: ProgressiveSimultaneousWeakenScheduleState;
  /** Optional for legacy encounters; stores the server-owned one-round Cloud linger. */
  lastElevatedArea?: ElevatedAreaReceipt;
  lastPerceptionArea?: PerceptionAreaReceipt;
  cloudAreaSchedule?: CloudAreaScheduleState;
  /** Optional append-only audit of Cloud re-evaluations. */
  cloudAreaResolutions?: readonly CloudAreaResolutionRecord[];
  concentrationAfflictions?: readonly PowerConcentrationAffliction[];
  concentrationWeakens?: readonly ConcentrationWeakenRecord[];
  nullifySuppressions?: readonly NullifySuppression[];
}

export type EncounterEvent =
  | { type: "add-participant"; participant: EncounterParticipant }
  | { type: "set-position-lock"; participantId: string; anchor: "token" | "remote-vehicle"; locked: boolean; expectedVersion: number }
  | { type: "set-minion-category"; participantId: string; minion: boolean; expectedVersion: number }
  | { type: "remove-participant"; participantId: string }
  | { type: "seize-initiative"; participantId: string }
  | {
      type: "set-initiative";
      participantId: string;
      initiative: number;
      tiebreaker?: number;
    }
  | {
      type: "set-position";
      participantId: string;
      position: EncounterPosition | null;
      expectedVersion?: number;
    }
  | {
      type: "set-vehicle-position";
      participantId: string;
      position: EncounterPosition | null;
      expectedVersion?: number;
    }
  | {
      type: "move-vehicle";
      participantId: string;
      expectedVersion?: number;
      mode: EquipmentVehicleMovementMode;
      position: EncounterPosition;
      controlMode?: EncounterVehicleControlMode;
    }
  | {
      type: "vehicle-maneuver";
      participantId: string;
      expectedVersion?: number;
      mode: EquipmentVehicleMovementMode;
      maneuverId: VehicleManeuverId;
      position: EncounterPosition;
      controlMode?: EncounterVehicleControlMode;
      /** Internal server-owned roll; remote parsers never accept this field. */
      d20?: number;
    }
  | {
      type: "resolve-vehicle-pursuit";
      pursuerParticipantId: string;
      expectedVersion?: number;
      pursuedParticipantId: string;
      /** Internal server-owned rolls; remote parsers never accept this field. */
      d20Rolls?: readonly [number, number, number];
    }
  | {
      type: "board-vehicle";
      passengerId: string;
      expectedVersion?: number;
      vehicleParticipantId: string;
    }
  | { type: "leave-vehicle"; passengerId: string; expectedVersion?: number }
  | {
      type: "set-size-rank";
      participantId: string;
      sizeRank: CharacterSizeRank;
    }
  | {
      type: "add-line-of-effect-blocker";
      blocker: EncounterLineOfEffectBlocker;
    }
  | {
      type: "remove-line-of-effect-blocker";
      blockerId: string;
    }
  | {
      type: "add-perception-blocker";
      participantId: string;
      sense: string;
    }
  | {
      type: "remove-perception-blocker";
      participantId: string;
      sense: string;
    }
  | { type: "add-confirmed-movement-zone"; zone: import("./confirmed-movement-terrain").ConfirmedMovementZone }
  | { type: "remove-confirmed-movement-zone"; zoneId: string }
  | { type: "confirm-inanimate-object-mass"; participantId: string; massRank: number }
  | { type: "start-encounter"; awareness?: readonly EncounterAwarenessChoice[]; combatantIds?: readonly string[] }
  | {
      type: "spend-action";
      participantId: string;
      expectedVersion?: number;
      actionType: EncounterActionType;
      actionNature?: EncounterActionNature;
      reactionTrigger?: EncounterReactionTrigger;
    }
  | {
      type: "set-direct-attack-visibility";
      attackerId: string;
      targetId: string;
      cover: DirectAttackCover;
      concealment: DirectAttackConcealment;
      expectedVersion: number;
    }
  | { type: "begin-defend"; participantId: string; expectedVersion?: number }
  | { type: "begin-aim"; participantId: string; expectedVersion?: number }
  | { type: "maintain-aim"; participantId: string; expectedVersion?: number }
  | { type: "delay-turn"; participantId: string; expectedVersion?: number }
  | {
      type: "spend-team-attack";
      participantIds: readonly string[];
      actionType: "standard";
      actionNature?: EncounterActionNature;
    }
  | {
      type: "record-reaction-trigger";
      trigger: EncounterReactionTrigger;
    }
  | {
      type: "record-reaction-dispatches";
      dispatches: readonly EncounterReactionDispatch[];
    }
  | {
      type: "complete-reaction-dispatches";
      dispatchIds: readonly string[];
      executions?: readonly EncounterReactionDispatchSuccessfulExecution[];
    }
  | {
      type: "claim-reaction-dispatches";
      claims: readonly EncounterReactionDispatchClaim[];
    }
  | {
      type: "release-reaction-dispatches";
      releases: readonly EncounterReactionDispatchRelease[];
    }
  | {
      type: "record-cure-use";
      participantId: string;
      turnKey: string;
    }
  | {
      type: "replace-secondary-effect-schedule";
      schedule: SecondaryEffectScheduleState;
    }
  | {
      type: "enqueue-secondary-effect-schedules";
      schedules: readonly SecondaryEffectSchedule[];
    }
  | {
      type: "consume-secondary-effect-schedules";
      dueTurnKey: string;
    }
  | {
      type: "replace-homing-attack-schedule";
      schedule: HomingAttackScheduleState;
    }
  | {
      type: "enqueue-homing-attack-schedules";
      schedules: readonly HomingAttackSchedule[];
    }
  | {
      type: "consume-homing-attack-schedules";
      dueTurnKey: string;
    }
  | {
      type: "replace-homing-multi-target-damage-schedule";
      schedule: HomingMultiTargetDamageScheduleState;
    }
  | {
      type: "enqueue-homing-multi-target-damage-schedules";
      schedules: readonly HomingMultiTargetDamageSchedule[];
    }
  | {
      type: "consume-homing-multi-target-damage-schedules";
      dueTurnKey: string;
    }
  | {
      type: "replace-homing-multi-target-affliction-schedule";
      schedule: HomingMultiTargetAfflictionScheduleState;
    }
  | {
      type: "enqueue-homing-multi-target-affliction-schedules";
      schedules: readonly HomingMultiTargetAfflictionSchedule[];
    }
  | {
      type: "consume-homing-multi-target-affliction-schedules";
      dueTurnKey: string;
    }
  | {
      type: "replace-homing-multi-target-weaken-schedule";
      schedule: HomingMultiTargetWeakenScheduleState;
    }
  | {
      type: "enqueue-homing-multi-target-weaken-schedules";
      schedules: readonly HomingMultiTargetWeakenSchedule[];
    }
  | {
      type: "consume-homing-multi-target-weaken-schedules";
      dueTurnKey: string;
    }
  | {
      type: "replace-homing-multi-target-schedule";
      schedule: HomingMultiTargetScheduleState;
    }
  | {
      type: "enqueue-homing-multi-target-schedules";
      schedules: readonly HomingMultiTargetScheduleEntry[];
    }
  | {
      type: "consume-homing-multi-target-schedules";
      dueTurnKey: string;
    }
  | {
      type: "break-homing-locks";
      observation: HomingLockBreakObservation;
    }
  | {
      type: "enqueue-affliction-recovery-schedules";
      schedules: readonly AfflictionRecoverySchedule[];
    }
  | {
      type: "remove-affliction-recovery-schedules";
      scheduleIds: readonly string[];
    }
  | {
      type: "replace-progressive-affliction-schedule";
      schedule: ProgressiveAfflictionScheduleState;
    }
  | {
      type: "enqueue-progressive-affliction-schedules";
      schedules: readonly ProgressiveAfflictionSchedule[];
    }
  | {
      type: "consume-progressive-affliction-schedules";
      dueTurnKey: string;
    }
  | {
      type: "replace-progressive-weaken-schedule";
      schedule: ProgressivePowerWeakenScheduleState;
    }
  | {
      type: "enqueue-progressive-weaken-schedules";
      schedules: readonly ProgressivePowerWeakenSchedule[];
    }
  | {
      type: "consume-progressive-weaken-schedules";
      dueTurnKey: string;
    }
  | {
      type: "replace-progressive-simultaneous-weaken-schedule";
      schedule: ProgressiveSimultaneousWeakenScheduleState;
    }
  | {
      type: "enqueue-progressive-simultaneous-weaken-schedules";
      schedules: readonly ProgressiveSimultaneousWeakenSchedule[];
    }
  | {
      type: "consume-progressive-simultaneous-weaken-schedules";
      dueTurnKey: string;
    }
  | {
      type: "replace-cloud-area-schedule";
      schedule: CloudAreaScheduleState;
    }
  | {
      type: "enqueue-cloud-area-schedules";
      schedules: readonly CloudAreaSchedule[];
    }
  | {
      type: "consume-cloud-area-schedules";
      dueTurnKey: string;
    }
  | {
      type: "record-cloud-area-resolutions";
      resolutions: readonly CloudAreaResolutionRecord[];
    }
  | {
      type: "replace-concentration-afflictions";
      concentrations: readonly PowerConcentrationAffliction[];
    }
  | {
      type: "enqueue-concentration-afflictions";
      concentrations: readonly PowerConcentrationAffliction[];
    }
  | {
      type: "remove-concentration-affliction";
      concentrationId: string;
    }
  | {
      type: "upsert-concentration-weaken";
      concentration: ConcentrationWeakenRecord;
    }
  | {
      type: "remove-concentration-weaken";
      concentrationId: string;
    }
  | {
      type: "upsert-nullify-suppression";
      suppression: NullifySuppression;
    }
  | {
      type: "remove-nullify-suppression";
      suppressionId: string;
    }
  | ({
      type: "convert-action";
      participantId: string;
      expectedVersion?: number;
    } & EncounterActionConversion)
  | {
      type: "grant-action";
      participantId: string;
      actionType: EncounterGrantableActionType;
      source: "extra-effort";
    }
  | { type: "record-elevated-area"; receipt: ElevatedAreaReceipt }
  | { type: "record-perception-area"; receipt: PerceptionAreaReceipt }
  | { type: "advance-turn"; cloudReview?: ElevatedCloudReview; expectedVersion?: number };
