export type ConstructAbsentAbilities =
  | "intellect-presence"
  | "strength-agility";

export interface CharacterConstructProfile {
  kind: "construct";
  absentAbilities: ConstructAbsentAbilities;
  noStamina: true;
  fortitudeImmunity: true;
}
