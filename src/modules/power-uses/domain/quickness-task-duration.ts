export type QuicknessTaskType = "physical" | "mental";
export type QuicknessScope =
  | { kind: "any" }
  | { kind: "type"; type: QuicknessTaskType }
  | { kind: "task"; taskId: string };

export interface QuicknessTaskDurationRequest {
  normalTimeRank: number | null;
  routineEligible: boolean;
  task: { type: QuicknessTaskType | "movement"; id?: string };
  quickness?: { effectiveRank: number; scope: QuicknessScope };
}

export type QuicknessTaskDuration =
  | { kind: "unknown-duration" }
  | { kind: "unchanged"; timeRank: number; reason: "movement" | "not-routine" | "no-effect" | "out-of-scope" }
  | { kind: "accelerated"; timeRank: number; freeActionNeedsApproval: boolean };

// Handbook p. 11. A rank outside the published table can still be used for
// rank arithmetic; don't display an invented exact clock duration.
const timeInSecondsByRank = [
  0.125, 0.25, 0.5, 1, 3, 6, 12, 30, 60, 120, 240, 480, 900, 1800,
  3600, 7200, 14400, 28800, 57600, 86400, 172800,
] as const;

export function getHandbookTimeRankSeconds(rank: number): number | undefined {
  return Number.isSafeInteger(rank) ? timeInSecondsByRank[rank + 5] : undefined;
}

/** Handbook pp. 174–175. This calculates task time, not action economy or check success. */
export function resolveQuicknessTaskDuration(input: QuicknessTaskDurationRequest): QuicknessTaskDuration {
  const { normalTimeRank, routineEligible, task, quickness } = input;
  if (normalTimeRank === null) return { kind: "unknown-duration" };
  if (!Number.isSafeInteger(normalTimeRank)) throw new RangeError("Normal time rank must be a safe integer");
  if (task.type === "movement") return { kind: "unchanged", timeRank: normalTimeRank, reason: "movement" };
  if (!routineEligible) return { kind: "unchanged", timeRank: normalTimeRank, reason: "not-routine" };
  if (quickness && (!Number.isSafeInteger(quickness.effectiveRank) || quickness.effectiveRank < 0)) {
    throw new RangeError("Effective Quickness rank must be a non-negative safe integer");
  }
  if (!quickness?.effectiveRank) return { kind: "unchanged", timeRank: normalTimeRank, reason: "no-effect" };
  const { scope } = quickness;
  if ((scope.kind === "type" && scope.type !== task.type) ||
      (scope.kind === "task" && (!scope.taskId.trim() || task.id !== scope.taskId))) {
    return { kind: "unchanged", timeRank: normalTimeRank, reason: "out-of-scope" };
  }
  const timeRank = normalTimeRank - quickness.effectiveRank;
  if (!Number.isSafeInteger(timeRank)) throw new RangeError("Adjusted time rank must be a safe integer");
  return { kind: "accelerated", timeRank, freeActionNeedsApproval: timeRank < -2 };
}
