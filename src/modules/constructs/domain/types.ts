export const CONSTRUCT_BUYBACK_ABILITIES = {
  "intellect-presence": ["INT", "PRE"],
  "strength-agility": ["FOR", "AGI"],
} as const;
export type ConstructBuybackAbility = "INT" | "PRE" | "FOR" | "AGI";

export type ConstructAbsentAbilities =
  | "intellect-presence"
  | "strength-agility";

export interface CharacterConstructProfile {
  kind: "construct";
  absentAbilities: ConstructAbsentAbilities;
  /** Sheet attribute rows hold the actual restored ranks. */
  restoredAbilities?: readonly ConstructBuybackAbility[];
  noStamina: true;
  fortitudeImmunity: true;
}
