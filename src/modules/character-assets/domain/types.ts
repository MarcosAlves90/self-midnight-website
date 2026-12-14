export type CharacterAssetKind = "equipment" | "device";

export type EquipmentWeaponCategory = "melee" | "ranged";

export interface EquipmentWeaponEffectProfile {
  effectId: string;
  rank: number;
  descriptors?: readonly string[];
  strengthBased?: boolean;
  /** Fictional Toughness rating for a Strength-based close weapon; not a real-world material spec. */
  strengthLimitRank?: number;
}

export interface EquipmentWeaponProfile {
  sessionPreset?: "light-pistol";
  kind: "weapon";
  category: EquipmentWeaponCategory;
  effect: EquipmentWeaponEffectProfile;
  criticalRange: number;
}

export type EquipmentArmorCategory = "archaic" | "modern" | "shield";

export interface EquipmentArmorProfile {
  sessionPreset?: "leather" | "chain-mail";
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

export type VehicleConstructionFeatureId = "remote-control" | "alarm" | "hidden-compartments" | "navigation";

export interface VehicleConstruction {
  version: 1;
  movementBilling: "alternate" | "independent";
  features: readonly { id: VehicleConstructionFeatureId; rank: number }[];
}

export interface EquipmentVehicleProfile {
  kind: "vehicle";
  size: EquipmentVehicleSize;
  strength: number;
  speed: readonly EquipmentVehicleMovementProfile[];
  defense: number;
  toughness: number;
  /** Midnight-declared additional passenger seats; the Handbook does not set capacity by size. */
  passengerCapacity?: number;
  /** Close Fortitude Affliction (dazed, stunned, incapacitated), paid as equipment. */
  mountedAfflictionRank?: number;
  features?: readonly string[];
  /** Versioned mechanical selections; legacy feature text stays descriptive. */
  construction?: VehicleConstruction;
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

export type HeadquartersStandardFacility =
  | "communications" | "computer" | "garage" | "gym" | "infirmary"
  | "laboratory" | "library" | "living-space" | "power-system";

export type HeadquartersFacility =
  | { id: HeadquartersStandardFacility }
  | { id: "workshop"; discipline: "general" | "technology" | "artifice" }
  | { id: "security-system"; ranks: number }
  | { id: "dual-size"; exterior: EquipmentHeadquartersSize };

export interface HeadquartersConstruction {
  version: 1;
  facilities: readonly HeadquartersFacility[];
}

export interface EquipmentHeadquartersProfile {
  kind: "headquarters";
  size: EquipmentHeadquartersSize;
  toughness: number;
  features?: readonly string[];
  construction?: HeadquartersConstruction;
}

export interface EquipmentToolProfile {
  kind: "tool";
  feature: "multi-tool";
  sessionPreset?: never;
}

export type CharacterAssetOperationalProfile =
  | EquipmentToolProfile
  | EquipmentWeaponProfile
  | EquipmentArmorProfile
  | EquipmentVehicleProfile
  | EquipmentHeadquartersProfile;

/** Stable same-sheet membership in one PE-funded exclusive handheld group. */
export type AlternateEquipmentKind = "item-modes" | "headquarters";

export interface AlternateEquipmentMembership {
  groupId: string;
  label: string;
  baseAssetId: string;
  /** Absent means individually carried items, not settings on one physical item. */
  kind?: AlternateEquipmentKind;
}

export interface AlternateVehicleEquipment {
  /** The full-cost vehicle whose Alternate Equipment array contains this vehicle. */
  baseVehicleAssetId: string;
  /** This vehicle's normal Equipment point cost before the alternate discount. */
  fullPointCost: number;
}

/** Server-managed funding applied to one canonical vehicle group for budget math. */
export interface CampaignVehicleCostShare {
  campaignId: string;
  vehicleAssetId: string;
  groupAssetIds: readonly string[];
  canonicalEquipmentCost: number;
  contributionPoints: number;
}

/** Read-only budget line derived from a campaign vehicle funding ledger. */
export interface CampaignVehicleContribution {
  campaignId: string;
  vehicleAssetId: string;
  groupAssetIds: readonly string[];
  canonicalEquipmentCost: number;
  contributionPoints: number;
}

export interface EquipmentCatalogSource {
  id: string;
  version: number;
}

export interface CharacterAsset {
  /** Copy lineage only; not ownership, price or eligibility authority. */
  catalogSource?: EquipmentCatalogSource;
  imageUrl?: string;
  id: string;
  name: string;
  kind: CharacterAssetKind;
  pointCost: number;
  descriptors?: readonly string[];
  notes?: string;
  linkedPowerIds?: readonly string[];
  /** Operational metadata only; power pricing remains on linked powers. */
  deviceRemovability?: "removable" | "easily-removable";
  deviceIndestructible?: boolean;
  profile?: CharacterAssetOperationalProfile;
  alternateVehicle?: AlternateVehicleEquipment;
  alternateEquipment?: AlternateEquipmentMembership;
  /** Transient metadata projected from the server-managed campaign ledger. */
  campaignVehicleCostShare?: CampaignVehicleCostShare;
  /** Read-only contribution asset projected from the campaign funding ledger. */
  campaignVehicleContribution?: CampaignVehicleContribution;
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
