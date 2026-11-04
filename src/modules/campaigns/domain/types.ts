export type CampaignRole = "administrator" | "member";

export interface CampaignMember {
  userId: string;
  role: CampaignRole;
  characterIds: string[];
  joinedAt: Date;
}

export interface CampaignInvitation {
  id: string;
  createdBy: string;
  tokenHash: string;
  createdAt: Date;
  expiresAt: Date;
  revokedAt?: Date;
  acceptedBy?: string;
  acceptedAt?: Date;
  declinedBy?: string;
  declinedAt?: Date;
}

export interface Campaign {
  id: string;
  name: string;
  ownerUserId: string;
  members: CampaignMember[];
  invitations: CampaignInvitation[];
  vehicleAssetIds: string[];
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CampaignCharacterReference {
  userId: string;
  characterId: string;
}

export interface CampaignVehicleFundingRecord {
  campaignId: string;
  vehicleAssetId: string;
  groupAssetIds: string[];
  vehicleName: string;
  canonicalEquipmentCost: number;
  contributionPoints: number;
  ownerUserId: string;
  ownerCharacterId: string;
  role: "owner" | "contributor";
}
