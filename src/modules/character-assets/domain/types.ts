export type CharacterAssetKind = "equipment" | "device";

export interface CharacterAsset {
  id: string;
  name: string;
  kind: CharacterAssetKind;
  pointCost: number;
  descriptors?: readonly string[];
  notes?: string;
  linkedPowerIds?: readonly string[];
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
