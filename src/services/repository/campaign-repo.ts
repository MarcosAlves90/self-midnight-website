import type { CharacterDocument } from "@/lib/types/character";
import type { CharacterAsset } from "@/modules/character-assets";
import type {
  Campaign,
  CampaignPowerPointGrant,
  CampaignVehicleFundingRecord,
} from "@/modules/campaigns";
import type { CampaignVehicleRecord } from "@/modules/vehicle-sharing";

export interface CampaignVehicleView {
  record: CampaignVehicleRecord;
  assets: readonly CharacterAsset[];
}

export interface CampaignDetail {
  campaign: Campaign;
  vehicles: readonly CampaignVehicleView[];
  powerPointGrants?: readonly CampaignPowerPointGrant[];
}

export function campaignPowerPointRecipientKey(
  userId: string,
  characterId: string,
): string {
  return JSON.stringify([userId, characterId]);
}

export function visiblePowerPointGrants(
  campaign: Campaign,
  userId: string,
  grants: readonly CampaignPowerPointGrant[],
): CampaignPowerPointGrant[] {
  const member = campaign.members.find(
    (candidate) => candidate.userId === userId,
  );
  if (!member) return [];
  if (member.role === "administrator") return [...grants];

  return grants.flatMap((grant) => {
    const recipients = grant.recipients.filter(
      (recipient) => recipient.userId === userId,
    );
    return recipients.length > 0 ? [{ ...grant, recipients }] : [];
  });
}

export interface CampaignPowerPointGrantCommand {
  idempotencyKey: string;
  amount: number;
  source: string;
  reason: string;
  recipients: Array<{ userId: string; characterId: string }>;
}

export type CampaignCommand =
  | { type: "create-invitation"; expectedVersion: number }
  | { type: "revoke-invitation"; invitationId: string; expectedVersion: number }
  | { type: "link-character"; characterId: string; expectedVersion: number }
  | { type: "remove-member"; userId: string; expectedVersion: number }
  | { type: "leave"; expectedVersion: number }
  | { type: "accept-invitation"; token: string }
  | { type: "decline-invitation"; token: string };

export type CampaignVehicleCommand =
  | { type: "register"; characterId: string; assetId: string }
  | {
      type: "lend";
      assetId: string;
      custodianUserId: string;
      custodianCharacterId: string;
      expectedVersion: number;
    }
  | { type: "return"; assetId: string; expectedVersion: number }
  | {
      type: "set-remote-control";
      assetId: string;
      expectedVersion: number;
      selection: {
        vehicleAssetId: string;
        sessionId: string;
        initialPosition?: { x: number; y: number };
      } | null;
    }
  | {
      type: "cost-shares";
      assetId: string;
      shares: CampaignVehicleRecord["costShares"];
      expectedVersion: number;
    }
  | {
      type: "offer-transfer";
      assetId: string;
      recipientUserId: string;
      recipientCharacterId: string;
      expectedVersion: number;
    }
  | {
      type: "accept-transfer";
      assetId: string;
      expectedVersion: number;
    }
  | { type: "unregister"; assetId: string; expectedVersion: number };

export interface CampaignRepository {
  listCampaigns(): Promise<Campaign[]>;
  getCampaign(campaignId: string): Promise<CampaignDetail>;
  previewInvitation(
    campaignId: string,
    token: string,
  ): Promise<{ campaignId: string; campaignName: string; expiresAt: Date }>;
  createCampaign(name: string): Promise<CampaignDetail>;
  runCampaignCommand(
    campaignId: string,
    command: CampaignCommand,
  ): Promise<{ detail?: CampaignDetail; invitationUrl?: string }>;
  runVehicleCommand(
    campaignId: string,
    command: CampaignVehicleCommand,
  ): Promise<CampaignDetail>;
  runPowerPointGrant(
    campaignId: string,
    command: CampaignPowerPointGrantCommand,
  ): Promise<CampaignDetail>;
}

export function projectCampaignVehicleFunding(
  character: CharacterDocument,
  funding: readonly CampaignVehicleFundingRecord[],
): CharacterDocument {
  const assets = [...(character.assets ?? [])].filter(
    (asset) => !asset.campaignVehicleContribution,
  );

  for (const entry of funding) {
    if (entry.headquarters?.markerOnly) continue;
    if (
      !Number.isInteger(entry.contributionPoints) ||
      entry.contributionPoints < 0
    ) {
      continue;
    }
    if (entry.role === "owner") {
      const assetIndex = assets.findIndex(
        (asset) => asset.id === entry.vehicleAssetId,
      );
      if (assetIndex < 0) continue;
      const asset = assets[assetIndex];
      assets[assetIndex] = {
        ...asset,
        campaignVehicleCostShare: {
          campaignId: entry.campaignId,
          vehicleAssetId: entry.vehicleAssetId,
          groupAssetIds: entry.groupAssetIds,
          canonicalEquipmentCost: entry.canonicalEquipmentCost,
          contributionPoints: entry.contributionPoints,
        },
      };
      continue;
    }
    if (entry.contributionPoints === 0) continue;
    assets.push({
      id: entry.headquarters
        ? `campaign-contribution:hq:${entry.campaignId}:${entry.headquarters.baseId}`
        : `campaign-contribution:${entry.campaignId}:${entry.vehicleAssetId}`,
      name: `Cota de Equipment: ${entry.vehicleName}`,
      kind: "equipment",
      pointCost: entry.contributionPoints,
      campaignVehicleContribution: {
        campaignId: entry.campaignId,
        vehicleAssetId: entry.vehicleAssetId,
        groupAssetIds: entry.groupAssetIds,
        canonicalEquipmentCost: entry.canonicalEquipmentCost,
        contributionPoints: entry.contributionPoints,
      },
    });
  }

  return {
    ...character,
    assets,
    campaignVehicleFunding: [...funding],
  };
}

export function stripProjectedCampaignAssets(
  assets: readonly CharacterAsset[] | undefined,
): CharacterAsset[] | undefined {
  if (assets === undefined) return undefined;
  return assets
    .filter((asset) => !asset.campaignVehicleContribution)
    .map((asset) => {
      const {
        campaignVehicleCostShare: _campaignVehicleCostShare,
        ...persistedAsset
      } = asset;
      return persistedAsset;
    });
}
