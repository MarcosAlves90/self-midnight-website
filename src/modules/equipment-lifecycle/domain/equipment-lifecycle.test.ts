import { describe, expect, it } from "vitest";

import type { CharacterAsset } from "../../character-assets";
import {
  applyEquipmentLifecycleEvent,
  createEquipmentLifecycleState,
  getEquipmentCondition,
} from "./equipment-lifecycle";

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

describe("equipment lifecycle", () => {
  it("treats an absent entry as intact and records a GM complication", () => {
    const initial = createEquipmentLifecycleState();

    const result = applyEquipmentLifecycleEvent(initial, [equipment], {
      type: "set-equipment-condition",
      participantId: "hero-1",
      assetId: equipment.id,
      condition: "damaged",
      source: "gm-complication",
    });

    expect(getEquipmentCondition(initial, "hero-1", equipment.id)).toBe(
      "intact",
    );
    expect(getEquipmentCondition(result.state, "hero-1", equipment.id)).toBe(
      "damaged",
    );
    expect(result.changed).toBe(true);
    expect(initial).toEqual(createEquipmentLifecycleState());
  });

  it("replaces lost or destroyed equipment without inventing a cost or timer", () => {
    const lost = applyEquipmentLifecycleEvent(
      createEquipmentLifecycleState(),
      [equipment],
      {
        type: "set-equipment-condition",
        participantId: "hero-1",
        assetId: equipment.id,
        condition: "lost",
        source: "gm-adjudication",
      },
    ).state;

    const restored = applyEquipmentLifecycleEvent(lost, [equipment], {
      type: "restore-equipment",
      participantId: "hero-1",
      assetId: equipment.id,
      source: "time-and-resources",
    });

    expect(getEquipmentCondition(restored.state, "hero-1", equipment.id)).toBe(
      "intact",
    );
    expect(restored.state).toEqual(createEquipmentLifecycleState());
    expect(restored).not.toHaveProperty("heroPoints");
    expect(restored).not.toHaveProperty("duration");
  });

  it("accepts the explicit hero-point replacement mode without spending the point here", () => {
    const damaged = applyEquipmentLifecycleEvent(
      createEquipmentLifecycleState(),
      [equipment],
      {
        type: "set-equipment-condition",
        participantId: "hero-1",
        assetId: equipment.id,
        condition: "destroyed",
        source: "gm-complication",
      },
    ).state;

    const restored = applyEquipmentLifecycleEvent(damaged, [equipment], {
      type: "restore-equipment",
      participantId: "hero-1",
      assetId: equipment.id,
      source: "hero-point-on-hand",
    });

    expect(getEquipmentCondition(restored.state, "hero-1", equipment.id)).toBe(
      "intact",
    );
  });

  it("updates a condition, treats a repeated state as a no-op and keeps entries unique", () => {
    const damaged = applyEquipmentLifecycleEvent(
      createEquipmentLifecycleState(),
      [equipment],
      {
        type: "set-equipment-condition",
        participantId: "hero-1",
        assetId: equipment.id,
        condition: "damaged",
        source: "gm-complication",
      },
    ).state;
    const repeated = applyEquipmentLifecycleEvent(damaged, [equipment], {
      type: "set-equipment-condition",
      participantId: "hero-1",
      assetId: equipment.id,
      condition: "damaged",
      source: "gm-adjudication",
    });
    const destroyed = applyEquipmentLifecycleEvent(damaged, [equipment], {
      type: "set-equipment-condition",
      participantId: "hero-1",
      assetId: equipment.id,
      condition: "destroyed",
      source: "gm-adjudication",
    });

    expect(repeated.changed).toBe(false);
    expect(repeated.state).toBe(damaged);
    expect(destroyed.state.entries).toEqual([
      {
        participantId: "hero-1",
        assetId: equipment.id,
        condition: "destroyed",
      },
    ]);
  });

  it("does not create a lifecycle entry for Devices", () => {
    expect(() =>
      applyEquipmentLifecycleEvent(createEquipmentLifecycleState(), [device], {
        type: "set-equipment-condition",
        participantId: "hero-1",
        assetId: device.id,
        condition: "lost",
        source: "gm-complication",
      }),
    ).toThrow("only equipment can have a lifecycle condition");
  });

  it("rejects invalid catalog, restore and event data before changing state", () => {
    const initial = createEquipmentLifecycleState();

    expect(() =>
      applyEquipmentLifecycleEvent(initial, [], {
        type: "set-equipment-condition",
        participantId: "hero-1",
        assetId: equipment.id,
        condition: "lost",
        source: "gm-complication",
      }),
    ).toThrow("asset must exist");
    expect(() =>
      applyEquipmentLifecycleEvent(initial, [equipment], {
        type: "restore-equipment",
        participantId: "hero-1",
        assetId: equipment.id,
        source: "time-and-resources",
      }),
    ).toThrow("equipment does not need replacement");
    expect(() =>
      applyEquipmentLifecycleEvent(initial, [equipment], {
        type: "set-equipment-condition",
        participantId: "hero-1",
        assetId: equipment.id,
        condition: "lost",
        source: "invalid" as "gm-complication",
      }),
    ).toThrow("equipment lifecycle source is invalid");
    expect(() =>
      applyEquipmentLifecycleEvent(
        {
          entries: [
            {
              participantId: "hero-1",
              assetId: "missing",
              condition: "lost",
            },
          ],
        },
        [equipment],
        {
          type: "set-equipment-condition",
          participantId: "hero-1",
          assetId: equipment.id,
          condition: "damaged",
          source: "gm-complication",
        },
      ),
    ).toThrow("asset must exist");
    expect(initial).toEqual(createEquipmentLifecycleState());
  });
});
