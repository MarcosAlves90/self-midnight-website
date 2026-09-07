export type CharacterAssetKind = "equipment" | "device";

export type EquipmentWeaponCategory = "melee" | "ranged";

export interface EquipmentWeaponEffectProfile {
  effectId: string;
  rank: number;
  descriptors?: readonly string[];
  strengthBased?: boolean;
}

export interface EquipmentWeaponProfile {
  kind: "weapon";
  category: EquipmentWeaponCategory;
  effect: EquipmentWeaponEffectProfile;
  criticalRange: number;
}

export type EquipmentArmorCategory = "archaic" | "modern" | "shield";

export interface EquipmentArmorProfile {
  kind: "armor";
  category: EquipmentArmorCategory;
  protectionRank?: number;
  activeDefenseBonus?: number;
  impervious?: boolean;
  limitedTo?: string;
}

export type CharacterAssetOperationalProfile =
  | EquipmentWeaponProfile
  | EquipmentArmorProfile;

export interface CharacterAsset {
  id: string;
  name: string;
  kind: CharacterAssetKind;
  pointCost: number;
  descriptors?: readonly string[];
  notes?: string;
  linkedPowerIds?: readonly string[];
  profile?: CharacterAssetOperationalProfile;
}

export interface EquipmentPointBreakdown {
  equipmentAdvantageRanks: number;
  allowance: number;
  spent: number;
  remaining: number;
}

export type CharacterAssetValidationSeverity = "error" | "not-evaluable";

export interface CharacterAssetValidationViolation {
  code: string;
  path: string;
  severity: CharacterAssetValidationSeverity;
  message: string;
}
