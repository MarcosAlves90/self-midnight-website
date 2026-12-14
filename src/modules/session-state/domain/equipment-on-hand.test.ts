import { describe, expect, it } from "vitest";

import {
  applySessionEvent,
  createSessionState,
  endSessionScene,
} from "./session-state";
import {
  createSessionEventJournal,
  replaySessionEventJournal,
  serializeSessionEventJournal,
} from "./session-event-journal";

describe("session equipment on-hand event", () => {
  it("records a scene grant without changing the original state", () => {
    const initial = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
    }).state;

    const granted = applySessionEvent(initial, {
      type: "grant-equipment-on-hand",
      participantId: "hero-1",
      assetId: "equipment-1",
    });

    expect(granted.state.participants["hero-1"].onHandAssetIds).toEqual([
      "equipment-1",
    ]);
    expect(initial.participants["hero-1"]).not.toHaveProperty("onHandAssetIds");
    expect(() =>
      applySessionEvent(granted.state, {
        type: "grant-equipment-on-hand",
        participantId: "hero-1",
        assetId: "equipment-1",
      }),
    ).toThrow("equipment is already on-hand");
  });

  it("expires all scene grants while preserving the participant", () => {
    const registered = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
    }).state;
    const active = applySessionEvent(registered, {
      type: "grant-equipment-on-hand",
      participantId: "hero-1",
      assetId: "equipment-1",
    }).state;

    const nextScene = endSessionScene(active);

    expect(nextScene.participants["hero-1"]).toMatchObject({
      heroPoints: 1,
      onHandAssetIds: [],
    });
  });

  it("clears only transient stowed readiness, preserving independently carried equipment", () => {
    const registered = applySessionEvent(createSessionState(), {
      type: "register-participant", participantId: "hero-1", kind: "character",
    }).state;
    const participant = registered.participants["hero-1"];
    const next = endSessionScene({ ...registered, participants: { "hero-1": { ...participant,
      onHandAssetIds: ["temporary"],
      sessionEquipment: { stowedWeaponIds: ["temporary", "independent"], readyWeaponIds: ["independent-ready"] },
    } } });
    expect(next.participants["hero-1"].sessionEquipment).toMatchObject({
      stowedWeaponIds: ["independent"], readyWeaponIds: ["independent-ready"],
    });
  });

  it("serializes and replays the grant after its hero point spend", () => {
    const journal = createSessionEventJournal([
      {
        eventId: "event-3",
        revision: 3,
        recordedAt: 3,
        source: "test",
        event: {
          type: "grant-equipment-on-hand",
          participantId: "hero-1",
          assetId: "equipment-1",
        },
      },
      {
        eventId: "event-2",
        revision: 2,
        recordedAt: 2,
        source: "test",
        event: {
          type: "spend-hero-point",
          participantId: "hero-1",
          purpose: "equipment-on-hand",
        },
      },
      {
        eventId: "event-1",
        revision: 1,
        recordedAt: 1,
        source: "test",
        event: {
          type: "register-participant",
          participantId: "hero-1",
          kind: "character",
        },
      },
    ]);

    const replayed = replaySessionEventJournal(
      createSessionEventJournal(
        JSON.parse(serializeSessionEventJournal(journal)).records,
      ),
    );

    expect(replayed.participants["hero-1"]).toMatchObject({
      heroPoints: 0,
      onHandAssetIds: ["equipment-1"],
    });
  });
});
