import type { Campaign, CampaignVehicleFundingRecord } from "./types";
import type { CampaignHeadquarters, HeadquartersContribution } from "./headquarters";

export type HeadquartersFundingKey = Pick<HeadquartersContribution, "userId" | "characterId">;
export const headquartersFundingKey = ({ userId, characterId }: HeadquartersFundingKey) =>
  JSON.stringify([userId, characterId]);

/** Personal alternatives use a separate item-equipment group; an empty list
 * removes shared financing entirely, never turns it into access or custody. */
export function normalizeHeadquartersContributions(
  campaign: Campaign,
  price: number,
  shares: readonly HeadquartersContribution[],
): HeadquartersContribution[] | undefined {
  if (!shares.length) return [];
  if (shares.length < 2 || new Set(shares.map(({ userId }) => userId)).size !== shares.length ||
      shares.some(({ userId, characterId, equipmentPoints }) =>
        !Number.isSafeInteger(equipmentPoints) || equipmentPoints <= 0 ||
        !campaign.members.some((member) => member.userId === userId && member.characterIds.includes(characterId))) ||
      shares.reduce((sum, { equipmentPoints }) => sum + equipmentPoints, 0) !== price)
    return undefined;
  return [...shares].sort((a, b) => headquartersFundingKey(a).localeCompare(headquartersFundingKey(b)));
}

/** Reject an unavailable or malformed authoritative ledger rather than
 * repairing it by accidentally dropping another campaign's contribution. */
export function readHeadquartersFunding(value: unknown): CampaignVehicleFundingRecord[] | undefined {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return;
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry) ||
        !["campaignId", "vehicleAssetId", "vehicleName", "ownerUserId", "ownerCharacterId"].every(
          (field) => typeof entry[field] === "string") ||
        !Array.isArray(entry.groupAssetIds) || !entry.groupAssetIds.every((id: unknown) => typeof id === "string") ||
        !Number.isSafeInteger(entry.canonicalEquipmentCost) || entry.canonicalEquipmentCost < 0 ||
        !Number.isSafeInteger(entry.contributionPoints) || entry.contributionPoints < 0 ||
        (entry.role !== "owner" && entry.role !== "contributor")) return;
    const hq = entry.headquarters;
    if (hq !== undefined && (typeof hq !== "object" || hq === null || Array.isArray(hq) ||
        Object.keys(hq).some((key) => key !== "baseId" && key !== "markerOnly") ||
        typeof hq.baseId !== "string" || !/^[a-f0-9]{64}$/.test(hq.baseId) ||
        (hq.markerOnly !== undefined && (hq.markerOnly !== true || entry.role !== "owner")))) return;
  }
  return value;
}

export function reviseHeadquartersFunding(
  campaignId: string,
  base: CampaignHeadquarters,
  key: HeadquartersFundingKey,
  current: readonly CampaignVehicleFundingRecord[],
): CampaignVehicleFundingRecord[] {
  const own = key.userId === base.ownerId && key.characterId === base.characterId;
  const result = current.filter((entry) => !(entry.headquarters?.baseId === base.id &&
    entry.campaignId === campaignId));
  const shares = base.contributions ?? [];
  const share = shares.find((entry) => entry.userId === key.userId && entry.characterId === key.characterId);
  const item = (assetId: string, name: string, price: number, points: number): CampaignVehicleFundingRecord => ({
    headquarters: { baseId: base.id },
    campaignId, vehicleAssetId: assetId, groupAssetIds: [assetId], vehicleName: name,
    canonicalEquipmentCost: price, contributionPoints: points,
    ownerUserId: base.ownerId, ownerCharacterId: base.characterId, role: own ? "owner" : "contributor",
  });
  if (base.active && shares.length && (own || share)) {
    result.push(item(base.assetId, base.name, base.constructionPrice ?? 0, share?.equipmentPoints ?? 0));
  } else if (base.active && own && base.constructionPrice !== undefined) {
    result.push({
      ...item(base.assetId, base.name, base.constructionPrice, base.constructionPrice),
      headquarters: { baseId: base.id, markerOnly: true },
    });
  }
  return result;
}

export function findProtectedHeadquartersAsset(
  funding: readonly CampaignVehicleFundingRecord[],
  assetId: string,
  allowed?: { campaignId: string; baseId: string },
): boolean {
  return funding.some((entry) => entry.role === "owner" && entry.groupAssetIds?.includes(assetId) &&
    (!allowed || entry.campaignId !== allowed.campaignId || entry.headquarters?.baseId !== allowed.baseId));
}
