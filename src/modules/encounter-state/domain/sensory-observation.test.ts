import { describe, expect, it } from "vitest";
import { evaluateSensoryPath, NORMAL_RANGED_SENSES, selectObservationOrigin } from "./sensory-observation";

const [sight, hearing] = NORMAL_RANGED_SENSES;
const local = { x: 100, y: 100 };

describe("typed encounter perception", () => {
  it("distinguishes acute detection from precise targeting at the confirmed location", () => {
    expect(evaluateSensoryPath(hearing, "clear", [])).toEqual({ state: "detected", acute: true });
    expect(evaluateSensoryPath(sight, "clear", [])).toEqual({
      state: "pinpointed", acute: true, partialConcealment: false,
    });
    expect(evaluateSensoryPath(sight, "unknown", [])).toEqual({ state: "unconfirmed" });
  });

  it("conceals only the selected sense or type and preserves the partial status", () => {
    const effects = [{ by: "sense", id: "normal-sight", level: "total" }] as const;
    expect(evaluateSensoryPath(sight, "clear", effects)).toEqual({ state: "concealed" });
    expect(evaluateSensoryPath({ ...sight, id: "infravision" }, "clear", effects).state).toBe("pinpointed");
    expect(evaluateSensoryPath(hearing, "clear", effects).state).toBe("detected");
    expect(evaluateSensoryPath(sight, "clear", [
      { by: "type", type: "visual", level: "partial" },
    ])).toEqual({ state: "pinpointed", acute: true, partialConcealment: true });
  });

  it("keeps penetrating obstacles separate from countering a Concealment power", () => {
    const total = [{ by: "type", type: "visual", level: "total" }] as const;
    expect(evaluateSensoryPath({ ...sight, penetratesObstacles: true }, "obscured", total).state).toBe("concealed");
    expect(evaluateSensoryPath({ ...sight, countersConcealment: true }, "obscured", []).state).toBe("concealed");
    expect(evaluateSensoryPath({ ...sight, countersConcealment: true }, "clear", total).state).toBe("pinpointed");
    expect(evaluateSensoryPath({ ...sight, penetratesObstacles: true }, "unknown", []).state).toBe("unconfirmed");
  });
});

describe("Remote Sensing origin", () => {
  it("uses the local position only with no active remote observation", () => {
    expect(selectObservationOrigin(local, "visual")).toEqual(local);
    expect(selectObservationOrigin(local, "auditory", {
      rank: 1, types: ["visual"], origin: { x: 160, y: 100 },
    })).toBeUndefined();
  });

  it("allows exactly 60 ft at rank 1 and 250 ft at rank 3 without diagonal rounding", () => {
    const origin = { x: 136, y: 148 };
    expect(selectObservationOrigin(local, "visual", { rank: 1, types: ["visual"], origin })).toEqual(origin);
    expect(selectObservationOrigin(local, "visual", {
      rank: 1, types: ["visual"], origin: { x: 137, y: 148 },
    })).toBeUndefined();
    expect(selectObservationOrigin(local, "visual", {
      rank: 3, types: ["visual"], origin: { x: 350, y: 100 },
    })).toEqual({ x: 350, y: 100 });
  });

  it("does not guess an origin with invalid distances, coordinates or an off-map caster", () => {
    const origin = { x: 130, y: 100 };
    for (const rank of [0, 1.5, 19, Infinity]) {
      expect(selectObservationOrigin(local, "visual", { rank, types: ["visual"], origin })).toBeUndefined();
    }
    expect(selectObservationOrigin(undefined, "visual", { rank: 1, types: ["visual"], origin })).toBeUndefined();
    expect(selectObservationOrigin(local, "visual", {
      rank: 1, types: ["visual"], origin: { x: 100.1, y: 100 },
    })).toBeUndefined();
  });
});
