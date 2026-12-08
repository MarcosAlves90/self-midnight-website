const travelSkillUses = new Set([
  "climb-surface", "swim-water", "ordinary-jump", "balance-surface",
  "run-faster", "follow-visual-trail", "contort-tight-space", "tumble-fall",
]);

export function isQuicknessMovementContext(contextId: string | undefined): boolean {
  return contextId !== undefined && travelSkillUses.has(contextId);
}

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

// Handbook p. 11. Calendar months and years are published units, not exact seconds.
const shortSeconds = [
  0.125, 0.25, 0.5, 1, 3, 6, 12, 30, 60, 120, 240, 480, 900, 1800,
  3600, 7200, 14400, 28800, 57600, 86400, 172800, 345600, 604800, 1209600,
] as const;
const longDurations = [
  [1, "month"], [2, "month"], [4, "month"], [8, "month"],
  [1.5, "year"], [3, "year"], [6, "year"], [12, "year"],
  [25, "year"], [50, "year"], [100, "year"], [200, "year"],
] as const;
export const MIN_PUBLISHED_TIME_RANK = -5;
export const MAX_PUBLISHED_TIME_RANK = 30;

export function getHandbookTimeRankSeconds(rank: number): number | undefined {
  return Number.isSafeInteger(rank) ? shortSeconds[rank - MIN_PUBLISHED_TIME_RANK] : undefined;
}

export function getHandbookCalendarDuration(rank: number): readonly [number, "month" | "year"] | undefined {
  return Number.isSafeInteger(rank) ? longDurations[rank - 19] : undefined;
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
