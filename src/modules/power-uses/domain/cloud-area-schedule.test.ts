import { describe, expect, it } from "vitest";
import type { Power } from "../../powers";
import type {
  PowerNullifyAreaPowerCheck,
  PowerNullifyAreaTarget,
} from "./execute-power-nullify";
import {
  CLOUD_AREA_SCHEDULE_VERSION,
  consumeCloudAreaSchedules,
  createCloudAreaScheduleState,
  createCloudAreaSchedules,
  validateCloudAreaScheduleState,
} from "./cloud-area-schedule";

const power = {
  id: "cloud-power",
  name: "Nuvem nula",
} as unknown as Power;

const powerCheck = {
  d20: 10,
  modifiers: [],
  modifierTotal: 0,
  total: 10,
} as PowerNullifyAreaPowerCheck;

const targets = [
  { targetId: "target-a" },
  { targetId: "target-b" },
] as unknown as readonly PowerNullifyAreaTarget[];

describe("Cloud Area schedule", () => {
  it("does not alias two elevated cast sites of the same power and round", () => {
    const input = {
      activationRound: 4, actorId: "actor", power, effectId: "nulificar",
      targets: [targets[0]], origin: { x: 0, y: 4 }, radiusFeet: 15, powerCheck,
    };
    const cast = (originZ: number) => createCloudAreaSchedules({
      ...input, elevation: { originZ, groundSurface: false },
    })[0];
    const floor = cast(0);
    const roof = cast(20);
    expect(floor.id).not.toBe(roof.id);
    expect(cast(20).id).toBe(roof.id);
    const due = consumeCloudAreaSchedules(createCloudAreaScheduleState([floor, roof]), "5:target-a");
    expect(due.due.map((item) => item.elevation?.originZ)).toEqual([0, 20]);
  });

  it("creates one deterministic entry per activation target for the next round", () => {
    const schedules = createCloudAreaSchedules({
      activationRound: 4,
      actorId: "actor",
      power,
      effectId: "nulificar",
      targets,
      origin: { x: 0, y: 0 },
      radiusFeet: 15,
      powerCheck,
    });

    expect(schedules).toHaveLength(2);
    expect(schedules.map((schedule) => schedule.dueTurnKey)).toEqual([
      "5:target-a",
      "5:target-b",
    ]);
    expect(schedules.every((schedule) => schedule.activationRound === 4)).toBe(
      true,
    );
    expect(new Set(schedules.map((schedule) => schedule.id)).size).toBe(2);
  });

  it("consumes each due entry exactly once and keeps unrelated entries", () => {
    const schedules = createCloudAreaSchedules({
      activationRound: 4,
      actorId: "actor",
      power,
      effectId: "nulificar",
      targets,
      origin: { x: 0, y: 0 },
      radiusFeet: 15,
      powerCheck,
    });
    const state = createCloudAreaScheduleState(schedules);

    const first = consumeCloudAreaSchedules(state, "5:target-a");
    expect(first.due.map((schedule) => schedule.target.targetId)).toEqual([
      "target-a",
    ]);
    expect(
      first.state.pending.map((schedule) => schedule.target.targetId),
    ).toEqual(["target-b"]);
    expect(consumeCloudAreaSchedules(first.state, "5:target-a").due).toEqual(
      [],
    );
  });

  it("validates the versioned persisted shape and rejects malformed values", () => {
    const state = createCloudAreaScheduleState();
    expect(state.version).toBe(CLOUD_AREA_SCHEDULE_VERSION);
    expect(() => validateCloudAreaScheduleState(state)).not.toThrow();
    expect(() =>
      validateCloudAreaScheduleState({ version: 2, pending: [] }),
    ).toThrow(/version/i);
    expect(() =>
      validateCloudAreaScheduleState({ version: 1, pending: [{ id: "" }] }),
    ).toThrow(/schedule|id/i);
  });

  it("rejects a schedule whose due turn key is not the next target turn", () => {
    const [schedule] = createCloudAreaSchedules({
      activationRound: 4,
      actorId: "actor",
      power,
      effectId: "nulificar",
      targets: [targets[0]],
      origin: { x: 0, y: 0 },
      radiusFeet: 15,
      powerCheck,
    });

    expect(() =>
      validateCloudAreaScheduleState({
        version: CLOUD_AREA_SCHEDULE_VERSION,
        pending: [{ ...schedule, dueTurnKey: "7:target-a" }],
      }),
    ).toThrow(/canonical/i);
  });
});
