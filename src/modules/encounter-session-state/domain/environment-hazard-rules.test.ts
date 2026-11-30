import { describe, expect, it } from "vitest";
import {
  classifySuffocationRound,
  getStandardFallDamageRank,
  getSuffocationBreathRounds,
  getSuffocationDifficulty,
  getTemperatureExposureDifficulty,
  getTemperatureExposureInterval,
} from "./environment-hazard-rules";

describe("Deluxe Handbook environmental exposure, p. 238", () => {
  it.each([[-4, 0], [-1, 2], [0, 4], [5, 14], [6, 16], [15, 16]])(
    "uses the capped fall formula for distance rank %s", (distance, damage) => {
      expect(getStandardFallDamageRank(distance)).toBe(damage);
    },
  );
  it("rejects untyped or incomplete hazard inputs instead of rolling by assumption", () => {
    for (const value of [2.5, Infinity, NaN]) expect(() => getStandardFallDamageRank(value)).toThrow();
    expect(() => getTemperatureExposureDifficulty(-1)).toThrow();
    expect(() => getSuffocationDifficulty(Number.MAX_SAFE_INTEGER)).toThrow();
  });
  it("distinguishes temperature exposure cadences and the cumulative DC", () => {
    expect(getTemperatureExposureInterval("uncomfortable")).toBe(3600);
    expect(getTemperatureExposureInterval("intense")).toBe(600);
    expect(getTemperatureExposureInterval("extreme")).toBe(60);
    expect(getTemperatureExposureDifficulty(0)).toBe(10);
    expect(getTemperatureExposureDifficulty(4)).toBe(14);
  });
  it("uses Stamina for the breath window and previous successful checks for the later DC", () => {
    expect(getSuffocationBreathRounds(3)).toBe(16);
    expect(getSuffocationBreathRounds(-5)).toBe(0);
    expect(getSuffocationDifficulty(0)).toBe(10);
    expect(getSuffocationDifficulty(4)).toBe(14);
  });

  it("does not roll while holding breath and schedules dying only in the round after failure", () => {
    expect(classifySuffocationRound({ elapsedRounds: 10, breathRounds: 10, priorSuccesses: 0 }))
      .toEqual({ kind: "holding-breath", roundsRemaining: 0 });
    expect(classifySuffocationRound({ elapsedRounds: 11, breathRounds: 10, priorSuccesses: 0 }))
      .toEqual({ kind: "fortitude", difficulty: 10 });
    expect(classifySuffocationRound({ elapsedRounds: 13, breathRounds: 10, priorSuccesses: 2 }))
      .toEqual({ kind: "fortitude", difficulty: 12 });
    expect(() => classifySuffocationRound({ elapsedRounds: 13, breathRounds: 10, priorSuccesses: 2, failedAtRound: 13 }))
      .toThrow(/já foi resolvida/);
    expect(classifySuffocationRound({ elapsedRounds: 14, breathRounds: 10, priorSuccesses: 2, failedAtRound: 13 }))
      .toEqual({ kind: "dying" });
  });
});
