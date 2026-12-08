export {
  getActiveDefenseCondition,
  getAppliedWeakenDefenseLoss,
  projectCharacterDefenses,
} from "./domain/project-character-defenses";
export { projectCharacterToughness } from "./domain/project-character-toughness";
export {
  CHARACTER_DEFENSE_IDS,
  type CharacterDefenseId,
  type CharacterDefenseProjection,
  type CharacterDefenseProjectionInput,
  type CharacterToughnessProjection,
  type CharacterToughnessProjectionInput,
  type ProjectedCharacterDefense,
} from "./domain/types";
export { getDefensePairLimitExcesses } from "./domain/project-defense-pair-limits";
