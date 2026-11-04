import { describe, expect, it } from "vitest";
import {
  acceptCampaignInvitation,
  createCampaign,
  createCampaignInvitation,
  registerCampaignCharacter,
} from "./campaign";

const now = new Date("2026-09-25T12:00:00.000Z");

describe("campaign membership", () => {
  it("creates an administrator-owned campaign and accepts a single-use invite", () => {
    const campaign = createCampaign({
      id: "campaign-1",
      name: "Midnight",
      ownerUserId: "owner-user",
      now,
    });
    const invited = createCampaignInvitation(
      campaign,
      {
        id: "invite-1",
        createdBy: "owner-user",
        tokenHash: "sha256:invite-token",
        expiresAt: new Date("2026-10-02T12:00:00.000Z"),
      },
      "owner-user",
      now,
    );

    const joined = acceptCampaignInvitation(
      invited,
      "sha256:invite-token",
      "member-user",
      now,
    );

    expect(joined.members.map(({ userId }) => userId)).toEqual([
      "owner-user",
      "member-user",
    ]);
    expect(joined.invitations[0]?.acceptedBy).toBe("member-user");
    expect(() =>
      acceptCampaignInvitation(
        joined,
        "sha256:invite-token",
        "third-user",
        now,
      ),
    ).toThrow(/usad|respondid|convite/i);
  });

  it("does not let a non-administrator create invitations or link another member's character", () => {
    const campaign = createCampaign({
      id: "campaign-1",
      name: "Midnight",
      ownerUserId: "owner-user",
      now,
    });
    const joined = acceptCampaignInvitation(
      createCampaignInvitation(
        campaign,
        {
          id: "invite-1",
          createdBy: "owner-user",
          tokenHash: "sha256:invite-token",
          expiresAt: new Date("2026-10-02T12:00:00.000Z"),
        },
        "owner-user",
        now,
      ),
      "sha256:invite-token",
      "member-user",
      now,
    );

    expect(() =>
      createCampaignInvitation(
        joined,
        {
          id: "invite-2",
          createdBy: "member-user",
          tokenHash: "sha256:other-token",
          expiresAt: new Date("2026-10-02T12:00:00.000Z"),
        },
        "member-user",
        now,
      ),
    ).toThrow(/administrador/i);
    expect(() =>
      registerCampaignCharacter(
        joined,
        "member-user",
        "owner-character",
        ["member-character"],
      ),
    ).toThrow(/personagem|membro/i);
  });

  it("rejects expired invitations", () => {
    const campaign = createCampaign({
      id: "campaign-1",
      name: "Midnight",
      ownerUserId: "owner-user",
      now,
    });
    const invited = createCampaignInvitation(
      campaign,
      {
        id: "invite-1",
        createdBy: "owner-user",
        tokenHash: "sha256:invite-token",
        expiresAt: new Date("2026-09-25T12:00:01.000Z"),
      },
      "owner-user",
      now,
    );

    expect(() =>
      acceptCampaignInvitation(
        invited,
        "sha256:invite-token",
        "member-user",
        new Date("2026-09-25T12:00:02.000Z"),
      ),
    ).toThrow(/expir|valid/i);
  });
});
