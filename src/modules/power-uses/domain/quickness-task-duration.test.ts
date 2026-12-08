import { describe, expect, it } from "vitest";
import { getHandbookCalendarDuration, getHandbookTimeRankSeconds, isQuicknessMovementContext, resolveQuicknessTaskDuration, type QuicknessTaskDurationRequest } from "./quickness-task-duration";

const request: QuicknessTaskDurationRequest = {
  normalTimeRank: 9, routineEligible: true, task: { type: "mental", id: "read" },
  quickness: { effectiveRank: 7, scope: { kind: "any" } },
};

describe("Quickness task duration", () => {
  it("reduces the handbook's hour-long routine task to 30 seconds at rank 7", () => {
    const result = resolveQuicknessTaskDuration(request);
    expect(result).toEqual({ kind: "accelerated", timeRank: 2, freeActionNeedsApproval: false });
    expect(getHandbookTimeRankSeconds(2)).toBe(30);
  });

  it.each([
    [{ ...request, routineEligible: false }, "not-routine"],
    [{ ...request, task: { type: "movement" } }, "movement"],
    [{ ...request, quickness: undefined }, "no-effect"],
    [{ ...request, quickness: { effectiveRank: 7, scope: { kind: "type", type: "physical" } } }, "out-of-scope"],
    [{ ...request, quickness: { effectiveRank: 7, scope: { kind: "task", taskId: "draft" } } }, "out-of-scope"],
  ] as const)("keeps the baseline for excluded cases", (input, reason) => {
    expect(resolveQuicknessTaskDuration(input)).toEqual({ kind: "unchanged", timeRank: 9, reason });
  });

  it("supports matching task types and exact named tasks, but not an unavailable baseline", () => {
    expect(resolveQuicknessTaskDuration({ ...request, quickness: {
      effectiveRank: 7, scope: { kind: "type", type: "mental" },
    }})).toMatchObject({ kind: "accelerated", timeRank: 2 });
    expect(resolveQuicknessTaskDuration({ ...request, quickness: {
      effectiveRank: 7, scope: { kind: "task", taskId: "read" },
    }})).toMatchObject({ kind: "accelerated", timeRank: 2 });
    expect(resolveQuicknessTaskDuration({ ...request, normalTimeRank: null })).toEqual({ kind: "unknown-duration" });
  });

  it.each([[-2, false], [-3, true], [-12, true]])(
    "never grants a free action; asks for a GM decision below one second at %s",
    (timeRank, freeActionNeedsApproval) => {
      expect(resolveQuicknessTaskDuration({ ...request, normalTimeRank: timeRank + 7 })).toEqual({
        kind: "accelerated", timeRank, freeActionNeedsApproval,
      });
    },
  );

  it.each(["run-faster", "follow-visual-trail", "contort-tight-space", "balance-surface"])(
    "treats %s as travel rather than a task to accelerate",
    (id) => expect(isQuicknessMovementContext(id)).toBe(true),
  );

  it("rejects faulty ranks and does not guess seconds for extrapolated ranks", () => {
    expect(() => resolveQuicknessTaskDuration({ ...request, normalTimeRank: 3.1 })).toThrow(RangeError);
    expect(() => resolveQuicknessTaskDuration({ ...request, quickness: {
      effectiveRank: Infinity, scope: { kind: "any" },
    }})).toThrow(RangeError);
    expect(getHandbookTimeRankSeconds(-6)).toBeUndefined();
    expect(getHandbookTimeRankSeconds(16)).toBe(345600);
    expect(getHandbookTimeRankSeconds(17)).toBe(604800);
    expect(getHandbookCalendarDuration(19)).toEqual([1, "month"]);
    expect(getHandbookCalendarDuration(30)).toEqual([200, "year"]);
    expect(getHandbookCalendarDuration(31)).toBeUndefined();
    expect(resolveQuicknessTaskDuration({ ...request, normalTimeRank: 30 })).toMatchObject({
      kind: "accelerated", timeRank: 23,
    });
    expect(getHandbookCalendarDuration(23)).toEqual([1.5, "year"]);
  });
});
