import { describe, expect, it } from "vitest";
import { planCampaignMemberErasure } from "./account-erasure-campaign-plan";

const date = new Date(0);
const campaign = {
  ownerUserId: "master",
  version: 5,
  memberUserIds: ["master", "former", "remaining"],
  members: [
    { userId: "master", role: "administrator" as const, characterIds: [], joinedAt: date },
    { userId: "former", role: "member" as const, characterIds: ["removed"], joinedAt: date },
    { userId: "remaining", role: "member" as const, characterIds: ["kept"], joinedAt: date },
  ],
  invitations: [
    { id: "old", createdBy: "master", acceptedBy: "former", tokenHash: "fixture", createdAt: date, expiresAt: date },
    { id: "kept", createdBy: "master", tokenHash: "fixture", createdAt: date, expiresAt: date },
  ],
};
describe("campaign detachment during account erasure", () => {
  it("removes the account from the live join index without reopening used invites", () => {
    const plan = planCampaignMemberErasure("former", campaign);
    expect(plan).toMatchObject({
      status: "detached", expectedVersion: 5, memberUserIds: ["master", "remaining"],
      invitations: [campaign.invitations[1]],
    });
    expect(campaign.memberUserIds).toHaveLength(3);
    if (plan.status !== "detached") throw new Error("expected detach");
    expect(plan.members[1]).toEqual(campaign.members[2]);
    expect(planCampaignMemberErasure("former", { ...campaign, ...plan })).toEqual({ status: "unchanged" });
  });

  it("fails closed on invalid indexes and protects the last master", () => {
    expect(planCampaignMemberErasure("former", { ...campaign, memberUserIds: ["master"] }))
      .toEqual({ status: "unsupported-roster" });
    expect(planCampaignMemberErasure("master", campaign))
      .toEqual({ status: "blocked-last-game-master" });
  });
});
