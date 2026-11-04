import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const collectionRoute = readFileSync(
  new URL("./route.ts", import.meta.url),
  "utf8",
);
const detailRoute = readFileSync(
  new URL("./[campaignId]/route.ts", import.meta.url),
  "utf8",
);
const vehicleRoute = readFileSync(
  new URL("./[campaignId]/vehicles/route.ts", import.meta.url),
  "utf8",
);
const helpers = readFileSync(new URL("./campaign-api.ts", import.meta.url), "utf8");

describe("campaign API access and persistence contract", () => {
  it("authenticates campaign creation and lists only campaigns containing the caller", () => {
    expect(collectionRoute).toContain("verifyCampaignRequest(request)");
    expect(collectionRoute).toContain('where("memberUserIds", "array-contains", actor.uid)');
    expect(collectionRoute).toContain("await reference.create(campaignDocument(campaign))");
  });

  it("limits campaign detail reads to members while allowing a validated invitation preview", () => {
    expect(detailRoute).toContain("if (inviteToken)");
    expect(detailRoute).toContain("invitationTokenHash(inviteToken)");
    expect(detailRoute).toContain("Acesso restrito aos membros da campanha.");
    expect(detailRoute).toContain("requireCampaignMember(current, actor.uid)");
  });

  it("requires administrator authority for membership changes and invitation management", () => {
    expect(detailRoute).toContain('case "create-invitation"');
    expect(detailRoute).toContain('case "revoke-invitation"');
    expect(detailRoute).toContain('case "remove-member"');
    expect(detailRoute.match(/requireCampaignAdministrator\(current, actor\.uid\)/g)).toHaveLength(2);
    expect(helpers).toContain("member.role === \"administrator\"");
  });

  it("applies vehicle custody and contribution operations inside versioned transactions", () => {
    expect(vehicleRoute).toContain("await db.runTransaction(async (transaction)");
    expect(vehicleRoute).toContain("requireCampaignMember(campaign, actor.uid)");
    expect(vehicleRoute).toContain("requiredVersion(body.expectedVersion) !== record.version");
    expect(vehicleRoute).toContain("transaction.create(registryRef, record)");
    expect(vehicleRoute).toContain("transaction.update(characterRef");
  });

  it("keeps invitation hashes private and verifies administrators from the campaign roster", () => {
    expect(helpers).toContain('invitations: campaign.invitations.map(({ tokenHash: _tokenHash, ...invitation }) => invitation)');
    expect(helpers).toContain("campaign.members.some((member) => member.userId === userId)");
    expect(helpers).toContain("member.userId === userId && member.role === \"administrator\"");
  });
});
