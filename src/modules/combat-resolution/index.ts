export { resolveAttack, resolveSavingThrow } from "./domain/resolve-combat";
export { resolveDefenselessAttack } from "./domain/resolve-defenseless-attack";
export {
  createCharacterDefenseTarget,
  type CharacterDefenseTargetRequest,
} from "./domain/create-character-defense-target";
export {
  createCharacterSavingThrowModifier,
  type CharacterSavingThrowModifierRequest,
} from "./domain/create-character-saving-throw-modifier";
export type {
  AttackTarget,
  AttackRequest,
  AttackResolution,
  DefenselessAttackMode,
  DefenselessAttackRequest,
  DefenselessAttackResolution,
  SavingThrowKind,
  SavingThrowRequest,
  SavingThrowResolution,
} from "./domain/types";
