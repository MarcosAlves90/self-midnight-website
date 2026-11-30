import { describe, expect, it } from "vitest";
import { parseEnvironmentHazardCommand } from "./environment-hazard-command";

const start = {
  action: "start", operationId: "req-1", expectedVersion: 4,
  sourceId: "chasm-1", participantId: "hero-1", profile: { kind: "fall", distanceRank: 4 },
};
const resolve = { action: "resolve", operationId: "req-2", expectedVersion: 5, exposureId: "req-1" };

describe("GM hazard command envelope", () => {
  it("accepts exact source/target, version and profile without adding a consequence", () => {
    expect(parseEnvironmentHazardCommand(start)).toEqual(start);
    expect(parseEnvironmentHazardCommand({ ...resolve, elapsedSeconds: 600 }))
      .toEqual({ ...resolve, elapsedSeconds: 600 });
    expect(parseEnvironmentHazardCommand({ ...resolve, action: "end" }))
      .toEqual({ ...resolve, action: "end" });
  });

  it.each([
    { ...start, difficulty: 1 },
    { ...start, profile: { kind: "fall", distanceRank: 4, damageRank: 99 } },
    { ...start, profile: { kind: "temperature", direction: "heat" } },
    { ...start, sourceId: " " },
    { ...resolve, success: true },
    { ...resolve, roll: 20 },
    { ...resolve, condition: "none" },
    { ...resolve, elapsedSeconds: -1 },
    { ...resolve, expectedVersion: 0 },
  ])("rejects unknown, incomplete or invalid client fields: %j", (value) => {
    expect(() => parseEnvironmentHazardCommand(value)).toThrow();
  });
});
