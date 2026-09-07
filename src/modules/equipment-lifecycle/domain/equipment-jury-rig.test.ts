import { describe, expect, it } from "vitest";

import type { CharacterAsset } from "../../character-assets";
import {
  applyEquipmentLifecycleEvent,
  createEquipmentLifecycleState,
  getEquipmentDamage,
  getEquipmentEffectiveCondition,
  getEquipmentEffectiveDamage,
} from "./equipment-lifecycle";
import {
  createEquipmentLifecycleEventRecord,
  createEquipmentLifecycleJournal,
  replayEquipmentLifecycleJournal,
} from "./equipment-lifecycle-journal";
import type { EquipmentLifecycleEvent } from "./types";

const equipment: CharacterAsset = {
  id: "equipment-1",
  name: "Pistola escondida",
  kind: "equipment",
  pointCost: 2,
};

function juryRigEvent(
  mode: "feature-loss" | "circumstance-penalty",
): Extract<EquipmentLifecycleEvent, { type: "jury-rig-equipment" }> {
  return {
    type: "jury-rig-equipment",
    participantId: "hero-1",
    assetId: equipment.id,
    mode,
    check: {
      skillId: "TECNOLOGIA",
      outcome: "success",
    },
    source: "technology-check",
  };
}

function expireEvent(): Extract<
  EquipmentLifecycleEvent,
  { type: "expire-jury-rigged-equipment" }
> {
  return {
    type: "expire-jury-rigged-equipment",
    participantId: "hero-1",
    assetId: equipment.id,
    source: "scene-end",
  };
}

function damagedState() {
  let state = applyEquipmentLifecycleEvent(
    createEquipmentLifecycleState(),
    [equipment],
    {
      type: "damage-equipment",
      participantId: "hero-1",
      assetId: equipment.id,
      mode: "feature-loss",
      source: "damage-resolution",
    },
  ).state;
  return applyEquipmentLifecycleEvent(state, [equipment], {
    type: "damage-equipment",
    participantId: "hero-1",
    assetId: equipment.id,
    mode: "circumstance-penalty",
    source: "damage-resolution",
  }).state;
}

describe("equipment jury-rig repair", () => {
  it("temporarily projects one repaired problem without erasing raw damage", () => {
    const state = damagedState();
    const juryRigged = applyEquipmentLifecycleEvent(
      state,
      [equipment],
      juryRigEvent("feature-loss"),
    ).state;

    expect(getEquipmentDamage(juryRigged, "hero-1", equipment.id)).toEqual({
      lostFeatureCount: 1,
      circumstancePenalty: 1,
    });
    expect(
      getEquipmentEffectiveDamage(juryRigged, "hero-1", equipment.id),
    ).toEqual({
      lostFeatureCount: 0,
      circumstancePenalty: 1,
    });
    expect(
      getEquipmentEffectiveCondition(juryRigged, "hero-1", equipment.id),
    ).toBe("damaged");
  });

  it("temporarily restores a single damaged problem to intact", () => {
    const state = applyEquipmentLifecycleEvent(
      createEquipmentLifecycleState(),
      [equipment],
      {
        type: "damage-equipment",
        participantId: "hero-1",
        assetId: equipment.id,
        mode: "circumstance-penalty",
        source: "damage-resolution",
      },
    ).state;
    const juryRigged = applyEquipmentLifecycleEvent(
      state,
      [equipment],
      juryRigEvent("circumstance-penalty"),
    ).state;

    expect(
      getEquipmentEffectiveCondition(juryRigged, "hero-1", equipment.id),
    ).toBe("intact");
    expect(
      getEquipmentEffectiveDamage(juryRigged, "hero-1", equipment.id),
    ).toEqual({ lostFeatureCount: 0, circumstancePenalty: 0 });
  });

  it("expires at scene end, is idempotent, and blocks another jury-rig", () => {
    const active = applyEquipmentLifecycleEvent(
      damagedState(),
      [equipment],
      juryRigEvent("feature-loss"),
    ).state;
    const expired = applyEquipmentLifecycleEvent(
      active,
      [equipment],
      expireEvent(),
    );
    const repeated = applyEquipmentLifecycleEvent(
      expired.state,
      [equipment],
      expireEvent(),
    );

    expect(
      getEquipmentEffectiveDamage(expired.state, "hero-1", equipment.id),
    ).toEqual({ lostFeatureCount: 1, circumstancePenalty: 1 });
    expect(repeated.changed).toBe(false);
    expect(repeated.state).toBe(expired.state);
    expect(() =>
      applyEquipmentLifecycleEvent(
        expired.state,
        [equipment],
        juryRigEvent("circumstance-penalty"),
      ),
    ).toThrow("equipment cannot be jury-rigged before full repair");
  });

  it("keeps the jury-rig lock when new damage is recorded before full repair", () => {
    const active = applyEquipmentLifecycleEvent(
      damagedState(),
      [equipment],
      juryRigEvent("feature-loss"),
    ).state;
    const damagedAgain = applyEquipmentLifecycleEvent(active, [equipment], {
      type: "damage-equipment",
      participantId: "hero-1",
      assetId: equipment.id,
      mode: "feature-loss",
      source: "damage-resolution",
    }).state;

    expect(
      getEquipmentEffectiveDamage(damagedAgain, "hero-1", equipment.id),
    ).toEqual({ lostFeatureCount: 1, circumstancePenalty: 1 });
    expect(() =>
      applyEquipmentLifecycleEvent(
        damagedAgain,
        [equipment],
        juryRigEvent("feature-loss"),
      ),
    ).toThrow("equipment cannot be jury-rigged before full repair");
  });

  it("replays jury-rig and scene expiration without losing the persistent damage", () => {
    const journal = createEquipmentLifecycleJournal([
      createEquipmentLifecycleEventRecord(
        {
          type: "damage-equipment",
          participantId: "hero-1",
          assetId: equipment.id,
          mode: "feature-loss",
          source: "damage-resolution",
        },
        { eventId: "damage-1", revision: 1, recordedAt: 1, source: "combat" },
      ),
      createEquipmentLifecycleEventRecord(juryRigEvent("feature-loss"), {
        eventId: "jury-1",
        revision: 2,
        recordedAt: 2,
        source: "technology",
      }),
      createEquipmentLifecycleEventRecord(expireEvent(), {
        eventId: "scene-end-1",
        revision: 3,
        recordedAt: 3,
        source: "scene",
      }),
    ]);

    const replayed = replayEquipmentLifecycleJournal(journal, [equipment]);
    expect(getEquipmentDamage(replayed, "hero-1", equipment.id)).toEqual({
      lostFeatureCount: 1,
      circumstancePenalty: 0,
    });
    expect(
      getEquipmentEffectiveCondition(replayed, "hero-1", equipment.id),
    ).toBe("damaged");
  });

  it("rejects invalid jury-rig evidence, unavailable items, and Devices", () => {
    expect(() =>
      applyEquipmentLifecycleEvent(damagedState(), [equipment], {
        ...juryRigEvent("feature-loss"),
        check: {
          skillId: "TECNOLOGIA",
          outcome: "failure" as "success",
        },
      }),
    ).toThrow("equipment jury-rig requires a successful Technology check");
    expect(() =>
      applyEquipmentLifecycleEvent(damagedState(), [equipment], {
        ...juryRigEvent("feature-loss"),
        mode: "invalid" as "feature-loss",
      }),
    ).toThrow("equipment jury-rig mode is invalid");
    expect(() =>
      applyEquipmentLifecycleEvent(
        createEquipmentLifecycleState(),
        [equipment],
        juryRigEvent("feature-loss"),
      ),
    ).toThrow("equipment does not need repair");
    expect(() =>
      applyEquipmentLifecycleEvent(
        createEquipmentLifecycleState(),
        [{ ...equipment, id: "device-1", kind: "device" }],
        {
          ...juryRigEvent("feature-loss"),
          assetId: "device-1",
        },
      ),
    ).toThrow("only equipment can have a lifecycle condition");
  });
});
