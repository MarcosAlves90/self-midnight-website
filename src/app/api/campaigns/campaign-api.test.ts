import { existsSync, readFileSync } from "node:fs";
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
const helpers = readFileSync(
  new URL("./campaign-api.ts", import.meta.url),
  "utf8",
);
const rules = readFileSync(
  new URL("../../../../firebase/firestore.rules", import.meta.url),
  "utf8",
);
const sheetContext = readFileSync(
  new URL("../../../contexts/CharacterSheetContext.tsx", import.meta.url),
  "utf8",
);
const characterRepository = readFileSync(
  new URL("../../../services/repository/character-repo.ts", import.meta.url),
  "utf8",
);
const localCampaignRepository = readFileSync(
  new URL(
    "../../../services/repository/local-campaign-repo.ts",
    import.meta.url,
  ),
  "utf8",
);
const localCharacterRepository = readFileSync(
  new URL(
    "../../../services/repository/local-character-repo.ts",
    import.meta.url,
  ),
  "utf8",
);
const grantRoutePath = new URL(
  "./[campaignId]/power-point-grants/route.ts",
  import.meta.url,
);
const grantRoute = existsSync(grantRoutePath)
  ? readFileSync(grantRoutePath, "utf8")
  : "";

describe("campaign API access and persistence contract", () => {
  it("authenticates campaign creation and lists only campaigns containing the caller", () => {
    expect(collectionRoute).toContain("verifyCampaignRequest(request)");
    expect(collectionRoute).toContain(
      'where("memberUserIds", "array-contains", actor.uid)',
    );
    expect(collectionRoute).toContain(
      "await reference.create(campaignDocument(campaign))",
    );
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
    expect(
      detailRoute.match(/requireCampaignAdministrator\(current, actor\.uid\)/g),
    ).toHaveLength(2);
    expect(helpers).toContain('member.role === "administrator"');
  });

  it("applies vehicle custody and contribution operations inside versioned transactions", () => {
    expect(vehicleRoute).toContain(
      "await db.runTransaction(async (transaction)",
    );
    expect(vehicleRoute).toContain(
      "requireCampaignMember(campaign, actor.uid)",
    );
    expect(vehicleRoute).toContain(
      "requiredVersion(body.expectedVersion) !== record.version",
    );
    expect(vehicleRoute).toContain("transaction.create(registryRef, record)");
    expect(vehicleRoute).toContain("transaction.update(characterRef");
  });

  it("keeps invitation hashes private and verifies administrators from the campaign roster", () => {
    expect(helpers).toContain("tokenHash: _tokenHash");
    expect(helpers).toContain("campaign.invitations.map");
    expect(helpers).toContain(
      "campaign.members.some((member) => member.userId === userId)",
    );
    expect(helpers).toContain(
      'member.userId === userId && member.role === "administrator"',
    );
  });

  it("protects GM award totals and ledger writes while feeding grants to live validation", () => {
    expect(rules).toContain('!("awardedPowerPoints" in request.resource.data)');
    expect(rules).toContain(
      'hasAny(["campaignVehicleFunding", "awardedPowerPoints"])',
    );
    expect(rules).toContain("match /powerPointGrants/{grantId}");
    expect(rules).toContain("allow write: if false");
    expect(characterRepository).toContain('key === "awardedPowerPoints"');
    expect(sheetContext).toContain(
      "awardedPowerPoints: state.awardedPowerPoints",
    );
  });

  it("grant history access is role-scoped with unambiguous recipient keys", async () => {
    const repository = await import("@/services/repository/campaign-repo");
    const recipientKey = (
      repository as unknown as {
        campaignPowerPointRecipientKey?: (
          userId: string,
          characterId: string,
        ) => string;
      }
    ).campaignPowerPointRecipientKey;
    expect(typeof recipientKey).toBe("function");
    if (!recipientKey) return;
    expect(recipientKey("a/b", "c")).not.toBe(recipientKey("a", "b/c"));
    expect(localCampaignRepository).toContain(
      "campaignPowerPointRecipientKey(",
    );
    expect(localCharacterRepository).toContain(
      "campaignPowerPointRecipientKey(",
    );
    expect(grantRoute).toContain("campaignPowerPointRecipientKey(");
    expect(vehicleRoute).not.toContain("powerPointGrants");

    type Recipient = {
      userId: string;
      characterId: string;
      balanceBefore: number;
      balanceAfter: number;
    };
    type Grant = {
      id: string;
      campaignId: string;
      amount: number;
      source: string;
      reason: string;
      createdBy: string;
      createdAt: Date;
      recipients: Recipient[];
    };
    type Campaign = { members: Array<{ userId: string; role: string }> };
    const visible = (
      repository as unknown as {
        visiblePowerPointGrants?: (
          campaign: Campaign,
          userId: string,
          grants: Grant[],
        ) => Grant[];
      }
    ).visiblePowerPointGrants;

    expect(typeof visible).toBe("function");
    if (!visible) return;

    const now = new Date("2026-01-01T00:00:00.000Z");
    const campaign: Campaign = {
      members: [
        { userId: "gm", role: "administrator" },
        { userId: "player-1", role: "member" },
        { userId: "player-2", role: "member" },
      ],
    };
    const grants: Grant[] = [
      {
        id: "grant-1",
        campaignId: "campaign-1",
        amount: 2,
        source: "Aventura",
        reason: "Objetivo concluído.",
        createdBy: "gm",
        createdAt: now,
        recipients: [
          {
            userId: "player-1",
            characterId: "hero-1",
            balanceBefore: 0,
            balanceAfter: 2,
          },
          {
            userId: "player-2",
            characterId: "hero-2",
            balanceBefore: 0,
            balanceAfter: 2,
          },
        ],
      },
      {
        id: "grant-2",
        campaignId: "campaign-1",
        amount: 1,
        source: "Aventura",
        reason: "Outra recompensa.",
        createdBy: "gm",
        createdAt: now,
        recipients: [
          {
            userId: "player-2",
            characterId: "hero-2",
            balanceBefore: 2,
            balanceAfter: 3,
          },
        ],
      },
    ];
    const sharedGrant = grants[0]!;
    const ownRecipient = sharedGrant.recipients[0]!;

    expect(visible(campaign, "gm", grants)).toEqual(grants);
    expect(visible(campaign, "player-1", grants)).toEqual([
      { ...sharedGrant, recipients: [ownRecipient] },
    ]);
    expect(visible(campaign, "outsider", grants)).toEqual([]);
    expect(detailRoute).toContain("visiblePowerPointGrants(");
    expect(localCampaignRepository).toContain("visiblePowerPointGrants(");
  });
});
