import { describe, expect, it } from "vitest";

import type { CharacterAsset } from "../../character-assets";
import {
  getEquipmentEffectiveCondition,
  getEquipmentEffectiveDamage,
} from "../../equipment-lifecycle";
import {
  advanceSessionDurations,
  applySessionEvent,
  createSessionState,
  endSessionScene,
  getEquipmentLifecycleState,
} from "./session-state";
import type { SessionEvent } from "./types";
import {
  createSessionEventJournal,
  replaySessionEventJournal,
} from "./session-event-journal";

const equipment: CharacterAsset = {
  id: "field-kit",
  name: "Kit de campo",
  kind: "equipment",
  pointCost: 2,
};

const device: CharacterAsset = {
  id: "energy-device",
  name: "Dispositivo de energia",
  kind: "device",
  pointCost: 4,
  linkedPowerIds: ["power-1"],
};

function registration(
  participantId: string,
  assets: readonly CharacterAsset[] = [equipment, device],
): SessionEvent {
  return {
    type: "register-participant",
    participantId,
    kind: "character",
    equipmentAssets: assets,
  };
}

function damage(
  participantId: string,
  mode: "feature-loss" | "circumstance-penalty",
): SessionEvent {
  return {
    type: "damage-equipment",
    participantId,
    assetId: equipment.id,
    mode,
    source: "gm-adjudication",
  };
}

describe("session equipment lifecycle", () => {
  it("snapshots only common Equipment and isolates the same asset id per participant", () => {
    let state = createSessionState();
    state = applySessionEvent(state, registration("hero-a")).state;
    state = applySessionEvent(state, registration("hero-b")).state;

    expect(state.participants["hero-a"].equipmentAssets).toEqual([equipment]);
    expect(state.participants["hero-a"].equipmentAssets).not.toBe(
      state.participants["hero-b"].equipmentAssets,
    );

    const damaged = applySessionEvent(state, damage("hero-a", "feature-loss"));

    expect(
      getEquipmentEffectiveDamage(
        getEquipmentLifecycleState(damaged.state, "hero-a"),
        "hero-a",
        equipment.id,
      ),
    ).toEqual({ lostFeatureCount: 1, circumstancePenalty: 0 });
    expect(
      getEquipmentLifecycleState(damaged.state, "hero-b").entries,
    ).toEqual([]);
  });

  it("keeps raw damage, exposes jury-rigged effectiveness, and expires it at scene end", () => {
    let state = applySessionEvent(
      createSessionState(),
      registration("hero"),
    ).state;
    state = applySessionEvent(state, damage("hero", "feature-loss")).state;
    state = applySessionEvent(state, {
      type: "jury-rig-equipment",
      participantId: "hero",
      assetId: equipment.id,
      mode: "feature-loss",
      check: { skillId: "TECNOLOGIA", outcome: "success" },
      source: "technology-check",
    }).state;

    const juryRigged = getEquipmentLifecycleState(state, "hero");
    expect(
      getEquipmentEffectiveDamage(juryRigged, "hero", equipment.id),
    ).toEqual({
      lostFeatureCount: 0,
      circumstancePenalty: 0,
    });
    expect(
      getEquipmentEffectiveCondition(juryRigged, "hero", equipment.id),
    ).toBe("intact");

    const ended = endSessionScene(state);
    const expired = getEquipmentLifecycleState(ended, "hero");
    expect(expired.entries[0]?.juryRigged).toMatchObject({ status: "expired" });
    expect(
      getEquipmentEffectiveDamage(expired, "hero", equipment.id),
    ).toEqual({
      lostFeatureCount: 1,
      circumstancePenalty: 0,
    });
    expect(
      getEquipmentEffectiveCondition(expired, "hero", equipment.id),
    ).toBe("damaged");
  });

  it("preserves the ledger through duration transforms and journal replay", () => {
    const records = [
      {
        eventId: "equipment-register",
        revision: 1,
        recordedAt: 1,
        source: "test",
        event: registration("hero"),
      },
      {
        eventId: "equipment-damage",
        revision: 2,
        recordedAt: 2,
        source: "test",
        event: damage("hero", "circumstance-penalty"),
      },
    ];
    const replayed = replaySessionEventJournal(
      createSessionEventJournal(records),
    );
    const advanced = advanceSessionDurations(replayed);

    expect(getEquipmentLifecycleState(advanced, "hero").entries).toEqual([
      {
        participantId: "hero",
        assetId: equipment.id,
        condition: "damaged",
        damage: { lostFeatureCount: 0, circumstancePenalty: 1 },
      },
    ]);
  });

  it("repairs damaged equipment only after an explicit successful Technology check", () => {
    let state = applySessionEvent(
      createSessionState(),
      registration("hero"),
    ).state;
    state = applySessionEvent(state, damage("hero", "feature-loss")).state;

    expect(() =>
      applySessionEvent(state, {
        type: "repair-equipment",
        participantId: "hero",
        assetId: equipment.id,
        check: { skillId: "TECNOLOGIA", outcome: "success" },
        source: "technology-check",
      }),
    ).not.toThrow();

    const repaired = applySessionEvent(state, {
      type: "repair-equipment",
      participantId: "hero",
      assetId: equipment.id,
      check: { skillId: "TECNOLOGIA", outcome: "success" },
      source: "technology-check",
    }).state;
    expect(getEquipmentLifecycleState(repaired, "hero").entries).toEqual([]);
  });
});
