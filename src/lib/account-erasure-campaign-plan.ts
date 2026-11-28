import type { Campaign } from "@/modules/campaigns/domain/types";
import { getAccountErasureCampaignBlock } from "./account-erasure-preflight";

type CampaignRecord = Pick<Campaign, "ownerUserId" | "members" | "invitations" | "version"> & {
  memberUserIds: readonly string[];
};

export type CampaignErasurePlan =
  | { status: "blocked-privileged" | "blocked-last-game-master" | "unsupported-roster" | "unchanged" }
  | {
      status: "detached";
      expectedVersion: number;
      members: Campaign["members"];
      memberUserIds: string[];
      invitations: Campaign["invitations"];
    };

/**
 * Detach only live membership and associated credentials. Shared historical
 * subcollections are separate work; this plan never claims to anonymize them.
 */
export function planCampaignMemberErasure(uid: string, campaign: CampaignRecord): CampaignErasurePlan {
  if (!uid || !Array.isArray(campaign.members) || !Array.isArray(campaign.invitations) ||
    !Array.isArray(campaign.memberUserIds) || !Number.isSafeInteger(campaign.version) ||
    campaign.version < 1) return { status: "unsupported-roster" };
  const protectedRole = getAccountErasureCampaignBlock(uid, [campaign]);
  if (protectedRole) return { status: protectedRole };
  const roster = campaign.members.map((member) => member?.userId);
  const indexed = new Set(campaign.memberUserIds);
  if (new Set(roster).size !== roster.length || indexed.size !== roster.length ||
    indexed.size !== campaign.memberUserIds.length ||
    roster.some((id) => typeof id !== "string" || !id || !indexed.has(id)) ||
    campaign.invitations.some((invitation) => !invitation || typeof invitation.createdBy !== "string")
  ) return { status: "unsupported-roster" };

  const members = campaign.members.filter((member) => member.userId !== uid);
  // A consumed invitation cannot be made live by simply dropping its
  // acceptedBy/declinedBy field, so remove the associated credential record.
  const invitations = campaign.invitations.filter((invitation) =>
    invitation.createdBy !== uid && invitation.acceptedBy !== uid && invitation.declinedBy !== uid);
  if (members.length === campaign.members.length && invitations.length === campaign.invitations.length)
    return { status: "unchanged" };
  return {
    status: "detached",
    expectedVersion: campaign.version,
    members,
    memberUserIds: members.map((member) => member.userId),
    invitations,
  };
}
