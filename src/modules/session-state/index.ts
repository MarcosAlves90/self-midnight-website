export {
  advanceConditionDurations,
  advanceSessionDurations,
  advanceSessionTurnDurations,
  applySessionEvent,
  collectTemporaryModifiers,
  consumeTemporaryModifiersForCheck,
  createSessionState,
  endSessionScene,
  getEquipmentLifecycleState,
  getSessionParticipantKind,
  getWeakenedTraitPoints,
  recoverSessionFatigue,
  recoverSessionState,
  startExtraEffortResistanceFatigue,
  settleDeferredResistanceFatigue,
} from "./domain/session-state";
export {
  DAMAGE_RESISTANCE_SOURCE,
  NATURAL_DAMAGE_CONDITION_IDS,
  getNaturalDamageRecoveryStep,
  recoverNaturalDamage,
} from "./domain/damage-recovery";
export { repairConstruct } from "./domain/construct-damage-repair";
export {
  INANIMATE_OBJECT_MATERIALS,
  INANIMATE_OBJECT_MATERIAL_TOUGHNESS,
  adjudicateInanimateObjectDamage,
  cloneInanimateObjectDamageState,
  cloneInanimateObjectProfile,
  createInanimateObjectParticipantRegistration,
  getInanimateObjectDamageStatus,
  getInanimateObjectToughness,
  repairInanimateObject,
  validateInanimateObjectDamageState,
  validateInanimateObjectProfile,
} from "./domain/inanimate-object";
export { advanceRegeneration } from "./domain/regeneration";
export {
  ABILITY_IDS,
  areBaseAbilityRankSnapshotsEqual,
  cloneBaseAbilityRankSnapshot,
  createBaseAbilityRankSnapshot,
  getAbilityIdFromTraitId,
} from "./domain/ability-rank-snapshot";
export {
  ABSENT_ABILITY_IDS,
  getSessionAbsentAbilityIds,
  hasSessionAbsentAbility,
} from "./domain/session-absent-ability";
export { getSessionActionRestriction } from "./domain/session-action-restriction";
export { getSessionAwareness } from "./domain/session-awareness";
export {
  DEBILITATED_ABILITY_IDS,
  DEBILITATED_CONDITION_IDS,
  getDebilitatedAbilityId,
  getSessionAbilityRankProjection,
  getSessionAbilityRankProjections,
  getSessionDebilitatedAbilityIds,
  hasSessionDebilitatedAbility,
  isDebilitatedCondition,
} from "./domain/session-debilitated-ability";
export { clampSessionWeakenLoss } from "./domain/session-weaken-limit";
export {
  diffSessionRecoveryPolicyAudit,
  projectSessionRecoveryPolicyAudit,
} from "./domain/session-recovery-policy-audit";
export type {
  SessionRecoveryPolicyAuditChange,
  SessionRecoveryPolicyAuditChangeKind,
  SessionRecoveryPolicyAuditEntry,
} from "./domain/session-recovery-policy-audit";
export { createSessionRecoveryPolicyAuditRecords } from "./domain/session-recovery-policy-audit-record";
export type {
  SessionRecoveryPolicyAuditRecord,
  SessionRecoveryPolicyAuditRecordMetadata,
} from "./domain/session-recovery-policy-audit-record";
export {
  planSessionRecoveryPolicyAuditRetention,
  querySessionRecoveryPolicyAuditRecords,
} from "./domain/session-recovery-policy-audit-history";
export type {
  SessionRecoveryPolicyAuditHistoryQuery,
  SessionRecoveryPolicyAuditRetentionPolicy,
} from "./domain/session-recovery-policy-audit-history";
export { classifySessionRecoveryPolicyAuditRecordWrite } from "./domain/session-recovery-policy-audit-storage-decision";
export type { SessionRecoveryPolicyAuditWriteDecision } from "./domain/session-recovery-policy-audit-storage-decision";
export {
  appendSessionEventRecord,
  classifySessionEventRecordWrite,
  createSessionEventJournal,
  parseSessionEventJournal,
  replaySessionEventJournal,
  serializeSessionEventJournal,
  SESSION_EVENT_JOURNAL_VERSION,
} from "./domain/session-event-journal";
export type {
  SessionEventJournal,
  SessionEventRecord,
  SessionEventWriteDecision,
} from "./domain/session-event-journal";
export {
  ATTACK_DISABLED_CONDITION_IDS,
  ATTACK_IMPAIRED_CONDITION_IDS,
  BOUND_CONDITION_IDS,
  DAZED_CONDITION_IDS,
  DEFENSELESS_CONDITION_IDS,
  DISABLED_CONDITION_IDS,
  FIGHTING_DISABLED_CONDITION_IDS,
  FIGHTING_IMPAIRED_CONDITION_IDS,
  EXHAUSTED_CONDITION_IDS,
  FATIGUED_CONDITION_IDS,
  HINDERED_CONDITION_IDS,
  IMMOBILE_CONDITION_IDS,
  INCAPACITATING_CONDITION_IDS,
  IMPAIRED_CONDITION_IDS,
  PARALYZED_CONDITION_IDS,
  PERCEPTION_DISABLED_CONDITION_IDS,
  PERCEPTION_IMPAIRED_CONDITION_IDS,
  PRONE_CONDITION_IDS,
  RESTRAINED_CONDITION_IDS,
  STUNNED_CONDITION_IDS,
  SURPRISED_CONDITION_IDS,
  UNAWARE_CONDITION_IDS,
  VULNERABLE_CONDITION_IDS,
  isDefenselessCondition,
  isDazedCondition,
  isAttackDisabledCondition,
  isAttackImpairedCondition,
  isDisabledCondition,
  isFightingDisabledCondition,
  isFightingImpairedCondition,
  isExhaustedCondition,
  isFatiguedCondition,
  isHinderedCondition,
  isBoundCondition,
  isImmobileCondition,
  isIncapacitatingCondition,
  isImpairedCondition,
  isParalyzedCondition,
  isPerceptionDisabledCondition,
  isPerceptionImpairedCondition,
  isProneCondition,
  isRestrainedCondition,
  isStunnedCondition,
  isSurprisedCondition,
  isUnawareCondition,
  isVulnerableCondition,
} from "./domain/condition-implications";
export { collectSessionConditionModifiers } from "./domain/session-condition-modifiers";
export {
  collectSessionAttackAbilityModifiers,
  collectSessionAttackConditionModifiers,
  collectSessionAttackModifiers,
} from "./domain/session-attack-modifiers";
export { getSessionMovementRestriction } from "./domain/session-movement-restriction";
export {
  assertSessionAttackAllowed,
  getSessionAttackRestriction,
} from "./domain/session-attack-restriction";
export { getSessionCheckRestriction } from "./domain/session-check-restriction";
export {
  isAsleepCondition,
  wakeAfterEffectResistance,
  wakeSessionParticipant,
} from "./domain/sleep-condition";
export type { CheckKind, CheckTrait } from "../check-resolution";
export type {
  AbilityId,
  AbilityRankSnapshotEntry,
  BaseAbilityRankSnapshot,
} from "./domain/ability-rank-snapshot";
export type { AbsentAbilityId } from "./domain/session-absent-ability";
export type {
  ConditionDuration,
  ConditionInstance,
  ComplicationOccurrence,
  ExtraEffortBenefit,
  ExtraEffortState,
  HeroPointPurpose,
  InanimateObjectDamageIntent,
  InanimateObjectDamageState,
  InanimateObjectMaterial,
  InanimateObjectProfile,
  InanimateObjectStructuralState,
  ParticipantSessionState,
  RegenerationProfile,
  RegenerationState,
  SessionEvent,
  SessionCheckModifierConsumption,
  SessionParticipantKind,
  SessionRestRecoveryRequest,
  SessionState,
  TemporaryModifier,
  WeakenedTrait,
  WeakenedTraitRecoveryPolicy,
} from "./domain/types";
export type {
  RegenerationAdvancePhase,
  RegenerationAdvanceResult,
} from "./domain/regeneration";
export type {
  NaturalDamageConditionId,
  NaturalDamageRecoveryResult,
  NaturalDamageRecoveryStep,
} from "./domain/damage-recovery";
export { isWeakenedTraitRecoveryPolicy } from "./domain/types";
export type { SessionActionRestriction } from "./domain/session-action-restriction";
export type { SessionAwareness } from "./domain/session-awareness";
export type {
  DebilitatedAbilityId,
  SessionAbilityRankProjection,
} from "./domain/session-debilitated-ability";
export type { SessionAttackRestriction } from "./domain/session-attack-restriction";
export type { SessionCheckRestriction } from "./domain/session-check-restriction";
export type { SessionMovementRestriction } from "./domain/session-movement-restriction";
export type {
  SessionAttackModifierRequest,
  SessionAttackRange,
} from "./domain/session-attack-modifiers";
export type {
  SessionWakeReason,
  WakeSessionParticipantRequest,
  WakeSessionParticipantResult,
} from "./domain/sleep-condition";
