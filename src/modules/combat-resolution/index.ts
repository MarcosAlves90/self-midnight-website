export {
  resolveAid,
  resolveAttack,
  resolveSavingThrow,
} from "./domain/resolve-combat";
export { resolveDefenselessAttack } from "./domain/resolve-defenseless-attack";
export {
  createCharacterDefenseTarget,
  type CharacterDefenseTargetRequest,
} from "./domain/create-character-defense-target";
export {
  createCharacterSavingThrowModifier,
  type CharacterSavingThrowModifierRequest,
} from "./domain/create-character-saving-throw-modifier";
export {
  buildCharacterSavingThrowRequest,
  getCharacterSavingThrowAutomaticFailureDetails,
  resolveCharacterSavingThrowOutcome,
} from "./domain/resolve-character-saving-throw";
export type {
  AidRequest,
  AidResolution,
  AttackTarget,
  AttackRequest,
  AttackResolution,
  DefenselessAttackMode,
  DefenselessAttackRequest,
  DefenselessAttackResolution,
  CharacterSavingThrowAutomaticFailure,
  CharacterSavingThrowCharacter,
  CharacterSavingThrowOutcome,
  CharacterSavingThrowRequest,
  CharacterSavingThrowResolution,
  SavingThrowKind,
  SavingThrowRequest,
  SavingThrowResolution,
} from "./domain/types";
