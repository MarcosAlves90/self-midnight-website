import type { Campaign } from "@/modules/campaigns";

export interface VehicleCostShare {
  userId: string;
  characterId: string;
  equipmentPoints: number;
}

export type CampaignVehicleCustody =
  | { kind: "campaign-storage" }
  | { kind: "member"; userId: string; characterId: string; since: Date };

export interface VehicleTransferOffer {
  id: string;
  fromUserId: string;
  fromCharacterId: string;
  recipientUserId: string;
  recipientCharacterId: string;
  offeredAt: Date;
  expiresAt: Date;
}

export interface VehicleTransferRecord {
  fromUserId: string;
  fromCharacterId: string;
  toUserId: string;
  toCharacterId: string;
  transferredAt: Date;
}

export interface CampaignVehicleRemoteControl {
  sessionId: string;
  vehicleAssetId: string;
  operatorUserId: string;
  operatorCharacterId: string;
}

export interface CampaignVehicleRecord {
  /** Current campaign-level control assignment, independent of encounter roster. */
  remoteControl?: CampaignVehicleRemoteControl;
  campaignId: string;
  /** Stable id of the canonical vehicle asset on its owner's character. */
  assetId: string;
  /** Alternate Vehicles members remain linked by their canonical asset ids. */
  groupAssetIds: string[];
  owner: { userId: string; characterId: string };
  custody: CampaignVehicleCustody;
  equipmentCost: number;
  constructionPricingVersion?: 1;
  costShares: VehicleCostShare[];
  version: number;
  transferOffer?: VehicleTransferOffer;
  transferHistory: VehicleTransferRecord[];
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateCampaignVehicleRecordInput {
  campaign: Campaign;
  asset: {
    id: string;
    pointCost: number;
    kind: string;
    profile?: { kind?: string };
    alternateVehicle?: { baseVehicleAssetId: string; fullPointCost: number };
  };
  ownerUserId: string;
  ownerCharacterId: string;
  equipmentCost?: number;
  constructionPricingVersion?: 1;
  now?: Date;
}
