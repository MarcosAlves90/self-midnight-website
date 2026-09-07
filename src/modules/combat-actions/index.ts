export { executeAid } from "./domain/execute-aid";
export type {
  AidExecutionRequest,
  AidExecutionResult,
} from "./domain/execute-aid";
export { executeAttack } from "./domain/execute-attack";
export type {
  AttackExecutionRequest,
  AttackExecutionResult,
} from "./domain/execute-attack";
export type { EncounterActionNature } from "../encounter-state";
export { recordContactOccurrence } from "./domain/record-contact";
export type {
  ContactOccurrenceRequest,
  ContactOccurrenceResult,
} from "./domain/record-contact";
export { executeSavingThrow } from "./domain/execute-saving-throw";
export type {
  SavingThrowExecutionRequest,
  SavingThrowExecutionResult,
} from "./domain/execute-saving-throw";
export { convertEncounterAction } from "./domain/convert-encounter-action";
export type { ActionConversionResult } from "./domain/convert-encounter-action";
export {
  assertEncounterCureAvailable,
  consumeEncounterAction,
  consumeEncounterCureAction,
  consumeEncounterCureRetryAction,
} from "./domain/consume-encounter-action";
