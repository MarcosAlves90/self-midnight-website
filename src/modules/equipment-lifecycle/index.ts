export {
  applyEquipmentLifecycleEvent,
  createEquipmentLifecycleState,
  getEquipmentDamage,
  getEquipmentCondition,
  validateEquipmentLifecycleEvent,
} from "./domain/equipment-lifecycle";
export {
  createAuthorizedEquipmentLifecycleEvent,
  createAuthorizedEquipmentLifecycleEventRecord,
} from "./application/equipment-lifecycle-authorization";
export {
  appendEquipmentLifecycleEventRecord,
  classifyEquipmentLifecycleEventRecordWrite,
  createEquipmentLifecycleEventRecord,
  createEquipmentLifecycleJournal,
  parseEquipmentLifecycleJournal,
  replayEquipmentLifecycleJournal,
  serializeEquipmentLifecycleJournal,
  EQUIPMENT_LIFECYCLE_JOURNAL_VERSION,
} from "./domain/equipment-lifecycle-journal";
export type {
  EquipmentLifecycleAuthorization,
  EquipmentLifecycleAdjudication,
} from "./application/equipment-lifecycle-authorization";
export type {
  EquipmentDamageMode,
  EquipmentDamageSource,
  EquipmentDamageState,
  EquipmentLifecycleApplyResult,
  EquipmentLifecycleCondition,
  EquipmentLifecycleDegradedCondition,
  EquipmentLifecycleEntry,
  EquipmentLifecycleEvent,
  EquipmentLifecycleState,
} from "./domain/types";
export type {
  EquipmentLifecycleEventRecord,
  EquipmentLifecycleEventRecordMetadata,
  EquipmentLifecycleEventWriteDecision,
  EquipmentLifecycleJournal,
} from "./domain/equipment-lifecycle-journal";
