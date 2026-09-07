import { describe, expect, it } from "vitest";

import { endSessionScene, type SessionState } from "../../session-state";
import type { CharacterAsset } from "../../character-assets";
import {
  executeEquipmentOnHand,
  getCharacterAssetAvailability,
} from "../index";

const equipment: CharacterAsset = {
  id: "equipment-1",
  name: "Pistola escondida",
  kind: "equipment",
  pointCost: 2,
};

const device: CharacterAsset = {
  id: "device-1",
  name: "Anel cósmico",
  kind: "device",
  pointCost: 4,
  linkedPowerIds: ["power-1"],
};

function sessionWithHero(
  heroPoints = 1,
  onHandAssetIds?: readonly string[],
): SessionState {
  return {
    participants: {
      "hero-1": {
        conditions: [],
        damage: 0,
        fatigue: 0,
        heroPoints,
        extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
        temporaryModifiers: [],
        ...(onHandAssetIds === undefined ? {} : { onHandAssetIds }),
      },
    },
  };
}

describe("equipment on-hand session use", () => {
  it("spends one hero point and grants equipment for the current scene after approval", () => {
    const initial = sessionWithHero(2);

    const result = executeEquipmentOnHand(
      initial,
      [equipment],
      { participantId: "hero-1", assetId: equipment.id },
      "approved",
    );

    expect(result.events).toEqual([
      {
        type: "spend-hero-point",
        participantId: "hero-1",
        purpose: "equipment-on-hand",
      },
      {
        type: "grant-equipment-on-hand",
        participantId: "hero-1",
        assetId: equipment.id,
      },
    ]);
    expect(result.session.participants["hero-1"]).toMatchObject({
      heroPoints: 1,
      onHandAssetIds: [equipment.id],
    });
    expect(initial.participants["hero-1"]).not.toHaveProperty("onHandAssetIds");
  });

  it("does not spend or grant when the GM denies the request", () => {
    const initial = sessionWithHero(1);

    const result = executeEquipmentOnHand(
      initial,
      [equipment],
      { participantId: "hero-1", assetId: equipment.id },
      "denied",
    );

    expect(result.events).toEqual([]);
    expect(result.session).toEqual(initial);
  });

  it("rejects Devices because they do not use the equipment on-hand rule", () => {
    expect(() =>
      executeEquipmentOnHand(
        sessionWithHero(),
        [device],
        { participantId: "hero-1", assetId: device.id },
        "approved",
      ),
    ).toThrow("only equipment can be requested on-hand");
  });

  it("does not spend when the equipment is already on-hand or the balance is empty", () => {
    expect(() =>
      executeEquipmentOnHand(
        sessionWithHero(1, [equipment.id]),
        [equipment],
        { participantId: "hero-1", assetId: equipment.id },
        "approved",
      ),
    ).toThrow("equipment is already on-hand");

    const initial = sessionWithHero(0);
    expect(() =>
      executeEquipmentOnHand(
        initial,
        [equipment],
        { participantId: "hero-1", assetId: equipment.id },
        "approved",
      ),
    ).toThrow("hero points balance is empty");
    expect(initial).toEqual(sessionWithHero(0));
  });

  it("projects Devices as available and owned equipment only while on-hand", () => {
    expect(
      getCharacterAssetAvailability(sessionWithHero(), [device], {
        participantId: "hero-1",
        assetId: device.id,
      }),
    ).toEqual({ status: "available", reason: "device", asset: device });
    expect(
      getCharacterAssetAvailability(sessionWithHero(), [equipment], {
        participantId: "hero-1",
        assetId: equipment.id,
      }),
    ).toEqual({ status: "not-on-hand", asset: equipment });
    expect(
      getCharacterAssetAvailability(
        sessionWithHero(1, [equipment.id]),
        [equipment],
        {
          participantId: "hero-1",
          assetId: equipment.id,
        },
      ),
    ).toEqual({
      status: "available",
      reason: "equipment-on-hand",
      asset: equipment,
    });
    expect(() =>
      getCharacterAssetAvailability(sessionWithHero(), [device], {
        participantId: "missing",
        assetId: device.id,
      }),
    ).toThrow("participant must exist");
  });

  it("expires on-hand equipment at the end of the scene", () => {
    const active = executeEquipmentOnHand(
      sessionWithHero(),
      [equipment],
      { participantId: "hero-1", assetId: equipment.id },
      "approved",
    ).session;

    expect(endSessionScene(active).participants["hero-1"]).toMatchObject({
      onHandAssetIds: [],
    });
  });

  it("rejects unknown assets and participants before spending", () => {
    expect(() =>
      executeEquipmentOnHand(
        sessionWithHero(),
        [],
        { participantId: "hero-1", assetId: equipment.id },
        "approved",
      ),
    ).toThrow("asset must exist");
    expect(() =>
      executeEquipmentOnHand(
        sessionWithHero(),
        [equipment],
        { participantId: "missing", assetId: equipment.id },
        "approved",
      ),
    ).toThrow("participant must exist");
  });
});
