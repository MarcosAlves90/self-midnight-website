export {
  applyEquipmentLifecycleEvent,
  createEquipmentLifecycleState,
  getEquipmentCondition,
} from "./domain/equipment-lifecycle";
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
