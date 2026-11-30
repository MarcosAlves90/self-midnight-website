export { isCreatedObjectParticipant, listEncounterMapParticipantIds } from "./domain/created-object-participants";
export {
  calculateInitiativeModifier,
  compareInitiativeParticipants,
  resolveInitiativeCheck,
  resolveInitiativeTies,
  startEncounterWithInitiative,
  validateInitiativeTieBreak,
  validateInitiativeProfile,
} from "./domain/initiative";
export type {
  InitiativeModifierInput,
  InitiativeOrderedParticipant,
  InitiativeProfile,
  InitiativeResolvedParticipant,
  InitiativeRoller,
  InitiativeStartParticipant,
  InitiativeStartResolution,
  InitiativeTieBreak,
} from "./domain/initiative";
export {
  createCharacterEncounterParticipantId,
  getActiveEncounterParticipantIdForUser,
  getEncounterParticipantUserId,
  hasEncounterParticipant,
  isEncounterParticipantOwnedBy,
} from "./domain/participant-identity";
export {
  BURST_AREA_DISTANCE_BASE_FEET,
  BURST_AREA_RADIUS_FEET,
  CLOUD_AREA_RADIUS_FEET,
  LINE_AREA_WIDTH_FEET,
  RANGED_SHORT_FEET_PER_RANK,
  SHAPEABLE_AREA_VOLUME_CUBIC_FEET,
  getBurstAreaDistanceFeet,
  getConeAreaDistanceFeet,
  getCylinderAreaDistanceFeet,
  getCloudAreaDistanceFeet,
  getCloudAreaDistanceRank,
  getLineAreaWidthFeet,
  getLineAreaLengthFeet,
  getRangedShortRangeFeet,
  isLineOfEffectBlocked,
  isValidEncounterDirection,
  isValidEncounterShapeableCell,
  isValidEncounterPosition,
  isWithinConeArea,
  isWithinCylinderArea,
  isWithinCloudArea,
  isWithinLineArea,
  isWithinDistance,
  isWithinShapeableArea,
  validateLineOfEffectBlocker,
  validateShapeableArea,
} from "./domain/area-geometry";
export {
  VEHICLE_MANEUVER_DEFINITIONS,
  getVehicleManeuverDefinition,
  getVehicleMovementDistanceFeet,
  isVehicleManeuverId,
  isWithinVehicleMovementRange,
} from "./domain/vehicle-movement";
export type { VehicleManeuverDefinition } from "./domain/vehicle-movement";
export {
  isEncounterVehicleControlMode,
  resolveVehicleControl,
  withRemoteVehiclePosition,
  withVehicleControlPosition,
} from "./domain/vehicle-control";
export {
  getEncounterVehiclePosition,
  getVehiclePassengerParticipantIds,
  validateVehiclePassengerRelationships,
  withVehiclePassengerPositions,
} from "./domain/vehicle-passengers";
export {
  assertEncounterReactionTriggerRecorded,
  assertEncounterTeamAttackAllowed,
  attachVehicleToEncounterParticipant,
  applyEncounterEvent,
  createEncounterState,
  declarePowerAttackManeuver,
  startEncounterStateWithInitiative,
  isEncounterPerceptionBlocked,
  getEncounterReactionDispatchId,
  getEncounterReactionDispatchExecutionId,
  getPendingEncounterReactionDispatches,
  validateEncounterReactionDispatchClaim,
  validateEncounterReactionDispatch,
  validateEncounterReactionDispatchExecution,
  validateEncounterReactionDispatchRelease,
  validateEncounterReactionTrigger,
  validateEncounterActionNature,
} from "./domain/encounter-state";
export {
  MAX_SUPPORTED_CHARACTER_SIZE_RANK,
  MIN_SUPPORTED_CHARACTER_SIZE_RANK,
  getEffectiveCharacterSizeRank,
  getTokenFootprint,
} from "./domain/character-size";
export type {
  CharacterSizeRank,
  TokenFootprint,
} from "./domain/character-size";
export {
  applyAuthorizedHomingLockBreak,
  createAuthorizedHomingLockBreakEvent,
  createAuthorizedHomingLockBreakEventRecord,
} from "./domain/homing-lock-break";
export type { AuthorizedHomingLockBreakEvent } from "./domain/homing-lock-break";
export {
  createHomingLockBreakAuthorization,
  HOMING_LOCK_BREAK_OBSERVER_ROLE,
} from "./application/homing-lock-break-authorization";
export type { EncounterAuthorizationPrincipal } from "./application/homing-lock-break-authorization";
export {
  ENCOUNTER_ROLES_CLAIM,
  extractEncounterRolesFromClaims,
} from "./application/encounter-authorization-claims";
export {
  ENCOUNTER_EVENT_JOURNAL_VERSION,
  appendEncounterEventRecord,
  classifyEncounterEventRecordWrite,
  createEncounterEventJournal,
  createEncounterEventRecord,
  parseEncounterEventJournal,
  replayEncounterEventJournal,
  serializeEncounterEventJournal,
} from "./domain/encounter-event-journal";
export {
  ATTACKED_REACTION_TRIGGER_KIND,
  DAMAGED_REACTION_TRIGGER_KIND,
  encounterReactionTriggerCatalog,
  getEncounterReactionTriggerDefinition,
  isKnownEncounterReactionTriggerKind,
  REACTION_TRIGGER_KINDS,
  TOUCHED_REACTION_TRIGGER_KIND,
} from "./domain/reaction-trigger-catalog";
export type {
  EncounterEventRecord,
  EncounterEventRecordMetadata,
} from "./domain/encounter-event-journal";
export type {
  ActionBudget,
  CloudAreaResolutionRecord,
  CloudAreaSchedule,
  CloudAreaScheduleState,
  DelayedTurn,
  EncounterActionConversion,
  EncounterActionNature,
  EncounterActionType,
  EncounterGrantableActionType,
  EncounterLineOfEffectBlocker,
  EncounterPerceptionBlocker,
  EncounterEvent,
  EncounterParticipant,
  EncounterPosition,
  EncounterShapeableCell,
  EncounterStandUpProfile,
  EncounterReactionDispatch,
  EncounterReactionDispatchClaim,
  EncounterReactionDispatchExecution,
  EncounterReactionDispatchFailedExecution,
  EncounterReactionDispatchRelease,
  EncounterReactionDispatchSelectionWindow,
  EncounterReactionDispatchStatus,
  EncounterReactionDispatchSuccessfulExecution,
  EncounterReactionTrigger,
  EncounterState,
  EncounterVehicleManeuverResolution,
  EncounterVehiclePursuitResolution,
  EncounterVehiclePursuitSideCheck,
  EncounterVehicleCampaignContext,
  EncounterVehicleOperatorSnapshot,
  EncounterVehicleControlMode,
  VehicleManeuverId,
} from "./domain/types";
export {
  assertReactionDispatchExecutionAuthorized,
  selectNextReactionDispatchForExecution,
  selectReactionDispatchForExecution,
} from "./domain/reaction-dispatch-selection";
export type { ReactionDispatchExecutionAuthorization } from "./domain/reaction-dispatch-selection";
export { planExpiredReactionDispatchReleases } from "./domain/reaction-dispatch-lease";
export type {
  ReactionDispatchLease,
  ReactionDispatchLeaseExpiryPolicy,
} from "./domain/reaction-dispatch-lease";
export { projectReactionDispatchAudit } from "./domain/reaction-dispatch-audit";
export type { ReactionDispatchAuditEntry } from "./domain/reaction-dispatch-audit";
export { diffReactionDispatchAudit } from "./domain/reaction-dispatch-audit-diff";
export type {
  ReactionDispatchAuditChange,
  ReactionDispatchAuditChangeKind,
} from "./domain/reaction-dispatch-audit-diff";
export { createReactionDispatchAuditRecords } from "./domain/reaction-dispatch-audit-record";
export type {
  ReactionDispatchAuditRecord,
  ReactionDispatchAuditRecordMetadata,
} from "./domain/reaction-dispatch-audit-record";
export { classifyReactionDispatchAuditWrite } from "./domain/reaction-dispatch-audit-storage-decision";
export type { ReactionDispatchAuditWriteDecision } from "./domain/reaction-dispatch-audit-storage-decision";
export {
  planReactionDispatchAuditRetention,
  queryReactionDispatchAuditRecords,
} from "./domain/reaction-dispatch-audit-history";
export type {
  ReactionDispatchAuditHistoryQuery,
  ReactionDispatchAuditRetentionPolicy,
} from "./domain/reaction-dispatch-audit-history";
export type {
  EncounterReactionTriggerCatalog,
  EncounterReactionTriggerDefinition,
  EncounterReactionTriggerKind,
} from "./domain/reaction-trigger-catalog";
export {
  assertEncounterCreationAuthorized,
  assertEncounterEventAuthorized,
  isEncounterSessionEvent,
} from "./application/encounter-event-policy";
export type {
  DeployAlternateVehicleCommand,
  RecoverHeroPointCommand,
  EncounterStandUpCommand,
  EncounterStandUpMethod,
  EncounterEventCommand,
  EncounterSessionEvent,
} from "./application/encounter-event-policy";
export type { EncounterEventAuthorizationInput } from "./application/encounter-event-policy";

export { isEncounterConstructCommand } from "./application/encounter-event-policy";
export type { EncounterConstructCommand } from "./application/encounter-event-policy";
export type {
  EncounterConstructAuthority,
  EncounterConstructControlAudit,
} from "./domain/types";
