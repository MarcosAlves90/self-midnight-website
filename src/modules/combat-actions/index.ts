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
export { executeTeamAttack } from "./domain/execute-team-attack";
export type {
  TeamAttackExecutionRequest,
  TeamAttackExecutionResult,
} from "./domain/execute-team-attack";
export { executeTeamAttackWithDamage } from "./domain/execute-team-attack-damage";
export type {
  TeamAttackDamageMemberRequest,
  TeamAttackDamageExecutionRequest,
  TeamAttackDamageExecutionResult,
} from "./domain/execute-team-attack-damage";
export { executeTeamAttackWithWeaken } from "./domain/execute-team-attack-weaken";
export type {
  TeamAttackWeakenMemberRequest,
  TeamAttackWeakenExecutionRequest,
  TeamAttackWeakenExecutionResult,
} from "./domain/execute-team-attack-weaken";
export { executeTeamAttackWithAffliction } from "./domain/execute-team-attack-affliction";
export type {
  TeamAttackAfflictionMemberRequest,
  TeamAttackAfflictionExecutionRequest,
  TeamAttackAfflictionExecutionResult,
} from "./domain/execute-team-attack-affliction";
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
  consumeTeamAttackActions,
  consumeEncounterCureAction,
  consumeEncounterCureRetryAction,
} from "./domain/consume-encounter-action";
