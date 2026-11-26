import { describe, expect, it } from "vitest";
import { canUseCampaignNpcSheet, getCampaignNpcOptions } from "./campaign-npcs";
import type { Campaign } from "./types";

const now = new Date();
const campaign: Campaign = {
  id: "campaign-1",
  name: "Campanha",
  ownerUserId: "gm",
  members: [
    {
      userId: "gm",
      role: "administrator",
      characterIds: ["sheet"],
      joinedAt: now,
    },
    { userId: "player", role: "member", characterIds: ["pc"], joinedAt: now },
  ],
  invitations: [],
  vehicleAssetIds: [],
  version: 1,
  createdAt: now,
  updatedAt: now,
};

describe("campaign NPC sheet authorization", () => {
  it("limits selectable NPCs to the campaign GM's own linked sheets", () => {
    expect(getCampaignNpcOptions([campaign], "gm", "gm", "sheet")).toEqual([
      { id: campaign.id, name: campaign.name },
    ]);
    expect(canUseCampaignNpcSheet(campaign, "gm", "gm", "unlinked")).toBe(
      false,
    );
    expect(canUseCampaignNpcSheet(campaign, "other-admin", "gm", "sheet")).toBe(
      false,
    );
    expect(canUseCampaignNpcSheet(campaign, "gm", "player", "pc")).toBe(false);
    expect(canUseCampaignNpcSheet(campaign, "player", "player", "pc")).toBe(
      false,
    );
  });
});
