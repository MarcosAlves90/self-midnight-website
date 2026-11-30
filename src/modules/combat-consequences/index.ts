export { applyAttackConsequence } from "./domain/apply-attack-consequence";
export type { AttackConsequenceResult } from "./domain/apply-attack-consequence";
export { applyAttackConsequences } from "./domain/apply-attack-consequences";
export type { AttackConsequencesResult } from "./domain/apply-attack-consequences";
export { applyAfflictionStage } from "./domain/apply-affliction-stage";
export type {
  AfflictionStage,
  AfflictionStageOptions,
  AfflictionStageResult,
} from "./domain/apply-affliction-stage";
export {
  applyDamageResistanceConsequences,
  DAMAGE_RESISTANCE_SOURCE,
} from "./domain/apply-damage-resistance-consequences";
export type {
  DamageResistanceConsequenceOptions,
  DamageResistanceConsequenceResult,
} from "./domain/apply-damage-resistance-consequences";
export { executeMoribundFortitudeCheck, getMoribundFortitudeModifiers, hasDiehardAdvantage } from "./domain/execute-moribund-fortitude-check";
export type {
  MoribundFortitudeCheckRequest,
  MoribundFortitudeCheckResult,
  MoribundFortitudeStatus,
} from "./domain/execute-moribund-fortitude-check";
export { executeMoribundTreatment } from "./domain/execute-moribund-treatment";
export type {
  MoribundTreatmentRequest,
  MoribundTreatmentResult,
  MoribundTreatmentStatus,
} from "./domain/execute-moribund-treatment";
export { executeTreatmentDiseasePoison } from "./domain/execute-treatment-disease-poison";
export type {
  TreatmentDiseasePoisonRequest,
  TreatmentDiseasePoisonResult,
} from "./domain/execute-treatment-disease-poison";
export { applySavingThrowConsequence } from "./domain/apply-saving-throw-consequence";
export { applySavingThrowConsequences } from "./domain/apply-saving-throw-consequences";
export type {
  AttackConsequence,
  CombatConsequence,
  SavingThrowConsequence,
  SavingThrowConsequenceResult,
} from "./domain/types";
export type { SavingThrowConsequencesResult } from "./domain/apply-saving-throw-consequences";
export { selectSavingThrowConsequences } from "./domain/select-saving-throw-consequences";
export type {
  SavingThrowConsequenceRule,
  SavingThrowConsequenceSelection,
} from "./domain/select-saving-throw-consequences";
export { validateSavingThrowConsequenceRules } from "./domain/select-saving-throw-consequences";
