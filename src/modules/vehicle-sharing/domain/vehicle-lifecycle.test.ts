import { describe, expect, it } from "vitest";
import {
  acceptVehicleTransfer,
  createCampaignVehicleRecord,
  createVehicleTransferOffer,
  lendCampaignVehicle,
  returnCampaignVehicle,
} from "./vehicle-lifecycle";
import { createCampaign } from "@/modules/campaigns";
import type { CharacterAsset } from "@/modules/character-assets";

const now = new Date("2026-09-25T12:00:00.000Z");
const vehicleAsset: CharacterAsset = {
  id: "vehicle-1",
  name: "Midnight Car",
  kind: "equipment",
  pointCost: 8,
  profile: {
    kind: "vehicle",
    size: "large",
    strength: 4,
    speed: [{ mode: "ground", effectId: "speed", rank: 5 }],
    defense: 8,
    toughness: 7,
  },
};

function campaign() {
  return {
    ...createCampaign({
      id: "campaign-1",
      name: "Midnight",
      ownerUserId: "owner-user",
      now,
    }),
    members: [
      {
        userId: "owner-user",
        role: "administrator" as const,
        characterIds: ["owner-character"],
        joinedAt: now,
      },
      {
        userId: "member-user",
        role: "member" as const,
        characterIds: ["member-character"],
        joinedAt: now,
      },
    ],
  };
}

describe("campaign vehicle lifecycle", () => {
  it("keeps a stable vehicle id while custody is lent and returned", () => {
    const group = campaign();
    const registered = createCampaignVehicleRecord({
      campaign: group,
      asset: vehicleAsset,
      ownerUserId: "owner-user",
      ownerCharacterId: "owner-character",
      now,
    });
    const loaned = lendCampaignVehicle(
      registered,
      group,
      "owner-user",
      { userId: "member-user", characterId: "member-character" },
      now,
    );
    const returned = returnCampaignVehicle(loaned, group, "member-user", now);

    expect(loaned.assetId).toBe("vehicle-1");
    expect(loaned.owner).toEqual({
      userId: "owner-user",
      characterId: "owner-character",
    });
    expect(loaned.custody).toMatchObject({
      kind: "member",
      userId: "member-user",
      characterId: "member-character",
    });
    expect(returned.assetId).toBe("vehicle-1");
    expect(returned.custody.kind).toBe("campaign-storage");
  });

  it("prevents concurrent loans and unauthorized custody changes", () => {
    const group = campaign();
    const registered = createCampaignVehicleRecord({
      campaign: group,
      asset: vehicleAsset,
      ownerUserId: "owner-user",
      ownerCharacterId: "owner-character",
      now,
    });
    const loaned = lendCampaignVehicle(
      registered,
      group,
      "owner-user",
      { userId: "member-user", characterId: "member-character" },
      now,
    );

    expect(() =>
      lendCampaignVehicle(
        loaned,
        group,
        "owner-user",
        { userId: "owner-user", characterId: "owner-character" },
        now,
      ),
    ).toThrow(/devol|custódia|cessão/i);
    expect(() =>
      returnCampaignVehicle(loaned, group, "outsider-user", now),
    ).toThrow(/permissão|custodiante|administrador/i);
  });

  it("requires the recipient to accept a transfer and preserves asset identity", () => {
    const group = campaign();
    const registered = createCampaignVehicleRecord({
      campaign: group,
      asset: vehicleAsset,
      ownerUserId: "owner-user",
      ownerCharacterId: "owner-character",
      now,
    });
    const offered = createVehicleTransferOffer(
      registered,
      group,
      "owner-user",
      { userId: "member-user", characterId: "member-character" },
      "transfer-1",
      new Date("2026-09-26T12:00:00.000Z"),
      now,
    );

    expect(() =>
      acceptVehicleTransfer(offered, group, "outsider-user", now),
    ).toThrow(/destinatário|permissão/i);
    const transferred = acceptVehicleTransfer(
      offered,
      group,
      "member-user",
      now,
    );

    expect(transferred.assetId).toBe("vehicle-1");
    expect(transferred.owner).toEqual({
      userId: "member-user",
      characterId: "member-character",
    });
  });
});
