import type { VehicleCostShare } from "./types";

export function validateVehicleCostShares(
  shares: readonly VehicleCostShare[],
  canonicalEquipmentCost: number,
  campaignMemberIds: readonly string[],
): { valid: boolean; total: number; reason?: string } {
  if (!Number.isInteger(canonicalEquipmentCost) || canonicalEquipmentCost < 0) {
    return { valid: false, total: 0, reason: "Invalid canonical cost" };
  }
  const seenCharacters = new Set<string>();
  let total = 0;
  for (const share of shares) {
    if (!campaignMemberIds.includes(share.userId)) {
      return {
        valid: false,
        total,
        reason: "Contributor is not a campaign member",
      };
    }
    if (!share.characterId.trim() || seenCharacters.has(share.characterId)) {
      return {
        valid: false,
        total,
        reason: "Contributor character is invalid or repeated",
      };
    }
    if (!Number.isInteger(share.equipmentPoints) || share.equipmentPoints < 0) {
      return {
        valid: false,
        total,
        reason: "Contributions must be non-negative integers",
      };
    }
    seenCharacters.add(share.characterId);
    total += share.equipmentPoints;
  }
  if (total !== canonicalEquipmentCost) {
    return {
      valid: false,
      total,
      reason: "Contributions must equal canonical cost",
    };
  }
  return { valid: true, total };
}

export function calculateAlternateVehicleGroupEquipmentCost(
  baseFullCost: number,
  alternateFullCosts: readonly number[],
): number {
  if (!Number.isInteger(baseFullCost) || baseFullCost < 0) {
    throw new Error(
      "O custo do veículo-base deve ser um inteiro não negativo.",
    );
  }
  if (
    alternateFullCosts.some(
      (cost) => !Number.isInteger(cost) || cost < 0 || cost > baseFullCost,
    )
  ) {
    throw new Error(
      "Cada veículo alternativo deve custar o mesmo ou menos que o veículo-base.",
    );
  }
  return baseFullCost + alternateFullCosts.length;
}
