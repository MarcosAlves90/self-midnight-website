export { resolveAttack, resolveSavingThrow } from "./domain/resolve-combat";
export {
  createCharacterDefenseTarget,
  type CharacterDefenseTargetRequest,
} from "./domain/create-character-defense-target";
export {
  createCharacterSavingThrowModifier,
  type CharacterSavingThrowModifierRequest,
} from "./domain/create-character-saving-throw-modifier";
export type {
  AttackRequest,
  AttackResolution,
  SavingThrowKind,
  SavingThrowRequest,
  SavingThrowResolution,
} from "./domain/types";
