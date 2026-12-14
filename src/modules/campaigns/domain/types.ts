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

export interface CampaignPowerPointGrantRecipient extends CampaignCharacterReference {
  balanceBefore: number;
  balanceAfter: number;
}

export interface CampaignPowerPointGrant {
  id: string;
  campaignId: string;
  amount: number;
  source: string;
  reason: string;
  createdBy: string;
  createdAt: Date;
  recipients: CampaignPowerPointGrantRecipient[];
}

export interface CampaignVehicleFundingRecord {
  /** Headquarters use the same protected Equipment ledger, with distinct registry identity. */
  headquarters?: { baseId: string; markerOnly?: true };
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
