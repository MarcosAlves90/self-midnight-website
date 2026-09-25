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

export type EquipmentVehicleSize =
  | "medium"
  | "large"
  | "huge"
  | "gargantuan"
  | "colossal"
  | "awesome";

export type EquipmentVehicleMovementMode =
  | "ground"
  | "water"
  | "air"
  | "space"
  | "special";

export interface EquipmentVehicleMovementProfile {
  mode: EquipmentVehicleMovementMode;
  effectId: string;
  rank: number;
}

export interface EquipmentVehicleSizeBaseline {
  strength: number;
  toughness: number;
  defense: number;
}

export interface EquipmentVehicleProfile {
  kind: "vehicle";
  size: EquipmentVehicleSize;
  strength: number;
  speed: readonly EquipmentVehicleMovementProfile[];
  defense: number;
  toughness: number;
  features?: readonly string[];
}

export type EquipmentHeadquartersSize =
  | "miniscule"
  | "fine"
  | "diminutive"
  | "tiny"
  | "small"
  | "medium"
  | "large"
  | "huge"
  | "gargantuan"
  | "colossal"
  | "awesome";

export interface EquipmentHeadquartersProfile {
  kind: "headquarters";
  size: EquipmentHeadquartersSize;
  toughness: number;
  features?: readonly string[];
}

export type CharacterAssetOperationalProfile =
  | EquipmentWeaponProfile
  | EquipmentArmorProfile
  | EquipmentVehicleProfile
  | EquipmentHeadquartersProfile;

export interface AlternateVehicleEquipment {
  /** The full-cost vehicle whose Alternate Equipment array contains this vehicle. */
  baseVehicleAssetId: string;
  /** This vehicle's normal Equipment point cost before the alternate discount. */
  fullPointCost: number;
}

export interface CharacterAsset {
  id: string;
  name: string;
  kind: CharacterAssetKind;
  pointCost: number;
  descriptors?: readonly string[];
  notes?: string;
  linkedPowerIds?: readonly string[];
  profile?: CharacterAssetOperationalProfile;
  alternateVehicle?: AlternateVehicleEquipment;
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
