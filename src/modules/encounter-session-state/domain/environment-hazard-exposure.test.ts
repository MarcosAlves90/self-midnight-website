import { expect, it } from "vitest";
import { getDueHazardStep, recordHazardStep, type HazardExposure } from "./environment-hazard-exposure";

const base = { id: "exposure", sourceId: "prep", participantId: "hero", startRound: 1, status: "active" } as const;

it("handles the fall once and refuses arbitrary exposure time", () => {
  const fall: HazardExposure = { ...base, profile: { kind: "fall", distanceRank: 5 }, progress: { kind: "fall" } };
  expect(() => getDueHazardStep(fall, { round: 1, elapsedSeconds: 30 })).toThrow(/apenas/);
  const step = getDueHazardStep(fall, { round: 1 });
  expect(step).toEqual({ kind: "fall", damageRank: 14 });
  expect(() => getDueHazardStep(recordHazardStep(fall, step), { round: 1 })).toThrow(/encerrada/);
});

it("uses one completed temperature interval per step and never repeats an already consumed interval", () => {
  const exposure: HazardExposure = { ...base,
    profile: { kind: "temperature", direction: "cold", intensity: "intense" },
    progress: { kind: "temperature", resolvedPeriods: 0 },
  };
  expect(() => getDueHazardStep(exposure, { round: 2, elapsedSeconds: 599 })).toThrow(/não terminou/);
  const step = getDueHazardStep(exposure, { round: 2, elapsedSeconds: 600 });
  expect(step).toEqual({ kind: "temperature", difficulty: 10, period: 1 });
  const saved = recordHazardStep(exposure, step, true);
  expect(() => getDueHazardStep(saved, { round: 2, elapsedSeconds: 600 })).toThrow(/não terminou/);
  expect(getDueHazardStep(saved, { round: 3, elapsedSeconds: 1500 }))
    .toEqual({ kind: "temperature", difficulty: 11, period: 2 });
});

it("isolates suffocation to the authoritative encounter round and persists successes and the delayed condition", () => {
  const initial: HazardExposure = { ...base, profile: { kind: "suffocation" },
    progress: { kind: "suffocation", breathRounds: 10, priorSuccesses: 0, lastElapsedRound: 0 } };
  expect(() => getDueHazardStep(initial, { round: 11 })).toThrow(/reserva/);
  const first = getDueHazardStep(initial, { round: 12 });
  const passed = recordHazardStep(initial, first, true);
  expect(() => getDueHazardStep(passed, { round: 12 })).toThrow(/já foi processada/);
  const next = getDueHazardStep(passed, { round: 13 });
  expect(next).toEqual({ kind: "breath", elapsedRounds: 12, difficulty: 11 });
  const failed = recordHazardStep(passed, next, false);
  expect(() => getDueHazardStep(failed, { round: 13 })).toThrow(/já foi processada/);
  const dying = getDueHazardStep(failed, { round: 14 });
  expect(dying).toEqual({ kind: "dying", elapsedRounds: 13 });
  const untreated = recordHazardStep(failed, dying);
  expect(untreated.status).toBe("active");
  expect(() => getDueHazardStep(untreated, { round: 15 })).toThrow(/voltar a respirar/);
});


it("processes unobserved breath rounds in order and schedules overdue dying with no new resistance", () => {
  const initial: HazardExposure = { ...base, profile: { kind: "suffocation" },
    progress: { kind: "suffocation", breathRounds: 10, priorSuccesses: 0, lastElapsedRound: 0 } };
  const first = getDueHazardStep(initial, { round: 16 });
  expect(first).toEqual({ kind: "breath", elapsedRounds: 11, difficulty: 10 });
  const passed = recordHazardStep(initial, first, true);
  const second = getDueHazardStep(passed, { round: 16 });
  expect(second).toEqual({ kind: "breath", elapsedRounds: 12, difficulty: 11 });
  const failed = recordHazardStep(passed, second, false);
  expect(getDueHazardStep(failed, { round: 16 })).toEqual({ kind: "dying", elapsedRounds: 13 });
});
