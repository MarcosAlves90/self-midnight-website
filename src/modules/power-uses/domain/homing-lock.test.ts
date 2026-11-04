import { describe, expect, it } from "vitest";

import {
  matchesHomingLockBreakOccurrence,
  validateHomingLockBreakObservation,
} from "./homing-lock";

describe("Homing lock break group claims", () => {
  it("accepts a multi-target group and keeps grouped occurrences distinct", () => {
    expect(() =>
      validateHomingLockBreakObservation({
        reason: "concealment",
        occurrences: [
          {
            kind: "damage",
            scheduleId: "action",
            occurrenceId: "target-a",
            groupId: "group-a",
          },
          {
            kind: "damage",
            scheduleId: "action",
            occurrenceId: "target-a",
            groupId: "group-b",
          },
        ],
      }),
    ).not.toThrow();
  });

  it("rejects empty or unitary group identities", () => {
    expect(() =>
      validateHomingLockBreakObservation({
        reason: "countered",
        occurrences: [
          {
            kind: "damage",
            scheduleId: "action",
            groupId: " ",
          },
        ],
      }),
    ).toThrow("group id must not be empty");

    expect(() =>
      validateHomingLockBreakObservation({
        reason: "countered",
        occurrences: [
          {
            kind: "single",
            scheduleId: "action",
            groupId: "group-a",
          },
        ],
      }),
    ).toThrow("group id is unsupported for single");
  });

  it("matches the exact group and keeps legacy claims conservative", () => {
    const grouped = {
      kind: "damage" as const,
      scheduleId: "action",
      occurrenceId: "target-a",
      groupId: "group-a",
    };
    expect(
      matchesHomingLockBreakOccurrence(
        grouped,
        "action",
        "target-a",
        "group-a",
      ),
    ).toBe(true);
    expect(
      matchesHomingLockBreakOccurrence(
        grouped,
        "action",
        "target-a",
        "group-b",
      ),
    ).toBe(false);
    expect(
      matchesHomingLockBreakOccurrence(
        grouped,
        "action",
        "target-a",
        undefined,
      ),
    ).toBe(false);

    const legacy = {
      kind: "damage" as const,
      scheduleId: "action",
      occurrenceId: "target-a",
    };
    expect(
      matchesHomingLockBreakOccurrence(legacy, "action", "target-a", undefined),
    ).toBe(true);
    expect(
      matchesHomingLockBreakOccurrence(legacy, "action", "target-a", "group-a"),
    ).toBe(false);
  });
});
